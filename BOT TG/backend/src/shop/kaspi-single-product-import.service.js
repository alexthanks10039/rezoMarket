import { createHash, randomUUID } from 'node:crypto';
import { pool } from './db.js';
import { fetchKaspiProductPageDetails } from './integrations/kaspi/product-page.js';
import { parseKaspiXmlOffer } from './integrations/kaspi/xml-offer.js';

const MERCHANT_ID = '398005';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const assertImageHost = (value) => {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  const allowed = host === 'kaspi.kz' || host.endsWith('.kaspi.kz')
    || host === 'cdn-kaspi.kz' || host.endsWith('.cdn-kaspi.kz');
  if (url.protocol !== 'https:' || !allowed) throw new Error('Kaspi image URL host is not allowed');
  return url;
};

const downloadKaspiImage = async (sourceUrl) => {
  const url = assertImageHost(sourceUrl);
  const response = await fetch(url, {
    headers: { accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8', 'user-agent': 'REZO-Market-Importer/1.0' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
  });
  if (response.status >= 300 && response.status < 400) throw new Error('Kaspi image redirected; refusing unverified redirect');
  if (!response.ok) {
    const error = new Error('Kaspi image returned HTTP ' + response.status);
    error.status = response.status;
    if (response.status === 429) { error.rateLimited = true; error.retryAfter = response.headers.get('retry-after'); }
    throw error;
  }
  const mimeType = String(response.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (!['image/jpeg','image/png','image/webp','image/avif'].includes(mimeType)) throw new Error('Kaspi image has unsupported content type');
  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (declaredLength > MAX_IMAGE_BYTES) throw new Error('Kaspi image exceeds 5 MB limit');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Kaspi image is empty or exceeds 5 MB limit');
  return { bytes, mimeType, sha256: createHash('sha256').update(bytes).digest('hex') };
};

const normalizeInput = (input = {}) => {
  const sourceUrl = String(input.sourceUrl || input.url || '').trim();
  const sku = String(input.sku || input.merchantSku || '').trim();
  const price = Number(input.price);
  const stockQuantity = input.stockQuantity == null || input.stockQuantity === '' ? null : Number(input.stockQuantity);
  const categorySlug = String(input.categorySlug || '').trim();
  if (!/^https:\/\/kaspi\.kz\/(?:shop\/)?p\/.+-\d{5,}\/?$/.test(sourceUrl)) throw new Error('A Kaspi product URL is required');
  if (!sku || sku.length > 160) throw new Error('Seller SKU from ACTIVE.xml is required');
  if (!Number.isFinite(price) || price <= 0) throw new Error('Price from ACTIVE.xml must be greater than zero');
  if (stockQuantity !== null && (!Number.isInteger(stockQuantity) || stockQuantity < 0)) throw new Error('Stock quantity must be a non-negative integer');
  return { sourceUrl, sku, price, stockQuantity, categorySlug, categoryTitle: String(input.categoryTitle || '').trim(), xmlTitle: String(input.title || '').trim(), xmlBrand: String(input.brand || '').trim() };
};

export const importKaspiSingleProduct = async (input = {}) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const xmlFields = input.xmlOffer ? parseKaspiXmlOffer(input.xmlOffer) : {};
  const item = normalizeInput({ ...input, ...xmlFields });
  const productId = item.sourceUrl.match(/-(\d{5,})\/?$/)?.[1];
  if (!productId) throw new Error('Kaspi product ID could not be extracted from URL');

  const details = await fetchKaspiProductPageDetails({ productId, sourceUrl: item.sourceUrl });
  if (!details.title) throw new Error('Kaspi parser did not extract the product title');
  if (!details.descriptionFound) throw new Error('Kaspi parser did not extract a product description; import stopped');
  if (!details.attributesFound) throw new Error('Kaspi parser did not extract product characteristics; import stopped');
  if (!details.imagesFound) throw new Error('Kaspi parser did not extract product images; import stopped');

  const sourceImages = details.images;
  const downloaded = [];
  for (const sourceImage of sourceImages) {
    downloaded.push({ sourceImage, ...(await downloadKaspiImage(sourceImage)) });
  }
  if (!downloaded.length) throw new Error('No product images were downloaded from Kaspi');

  const client = await pool.connect();
  const productKey = 'kaspi_' + productId;
  const slugBase = details.title.toLocaleLowerCase('ru')
    .replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'kaspi-product';
  const slug = slugBase + '-' + productId;
  try {
    await client.query('BEGIN');
    let category;
    if (item.categorySlug) {
      category = await client.query('SELECT id,title,slug FROM shop_categories WHERE slug=$1 AND is_active=true LIMIT 1', [item.categorySlug]);
      if (!category.rows[0]) throw new Error('Selected REZO category does not exist or is inactive');
    } else {
      const categoryTitle = details.category || item.categoryTitle || 'Импорт Kaspi';
      category = await client.query('SELECT id,title,slug FROM shop_categories WHERE lower(title)=lower($1) AND is_active=true LIMIT 1', [categoryTitle]);
      if (!category.rows[0]) {
        const categoryHash = createHash('sha1').update(categoryTitle.toLocaleLowerCase('ru')).digest('hex').slice(0, 10);
        const categorySlug = 'kaspi-' + categoryHash;
        const categoryId = 'kaspi_cat_' + categoryHash;
        category = await client.query(
          `INSERT INTO shop_categories(id,title,slug,description,sort_order,is_active)
           VALUES($1,$2,$3,'Автоматически создано при импорте категории Kaspi',999,true)
           ON CONFLICT(slug) DO UPDATE SET title=EXCLUDED.title,is_active=true,updated_at=now()
           RETURNING id,title,slug`,
          [categoryId, categoryTitle, categorySlug],
        );
      }
      if (details.category) {
        await client.query(
          `INSERT INTO catalog_category_mappings(source_platform,source_category,category_id)
           VALUES('kaspi',$1,$2)
           ON CONFLICT(source_platform,source_category) DO UPDATE SET category_id=EXCLUDED.category_id,updated_at=now()`,
          [details.category, category.rows[0].id],
        );
      }
    }

    const existing = await client.query("SELECT id FROM shop_products WHERE id=$1 OR (sku=$2 AND is_demo=false) LIMIT 1", [productKey, item.sku]);
    const linked = existing.rows[0] ? null : await client.query("SELECT product_id AS id FROM product_channel_listings WHERE channel_id='kaspi' AND external_product_id=$1 LIMIT 1", [productId]);
    const savedId = existing.rows[0]?.id || linked?.rows[0]?.id || productKey;
    const title = details.title || item.xmlTitle;
    const brand = details.brand || item.xmlBrand || null;
    await client.query(
      `INSERT INTO shop_products(id,category_id,title,slug,sku,description,brand,specs,tags,images,is_active,is_demo,source,publication_status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'[]'::jsonb,'[]'::jsonb,true,false,'kaspi','published')
       ON CONFLICT(id) DO UPDATE SET category_id=EXCLUDED.category_id,title=EXCLUDED.title,slug=EXCLUDED.slug,sku=EXCLUDED.sku,
       description=EXCLUDED.description,brand=EXCLUDED.brand,specs=EXCLUDED.specs,images='[]'::jsonb,is_active=true,is_demo=false,
       source='kaspi',publication_status='published',updated_at=now()`,
      [savedId, category.rows[0].id, title, slug, item.sku, details.description, brand, JSON.stringify(details.attributes)],
    );

    const media = [];
    for (let index = 0; index < downloaded.length; index += 1) {
      const image = downloaded[index];
      const mediaId = 'kaspi_media_' + randomUUID();
      const inserted = await client.query(
        `INSERT INTO shop_product_media(id,product_id,source_url,mime_type,byte_size,sha256,content,sort_order)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT(product_id,sha256) DO UPDATE SET source_url=EXCLUDED.source_url
         RETURNING id`,
        [mediaId, savedId, image.sourceImage, image.mimeType, image.bytes.length, image.sha256, image.bytes, index],
      );
      media.push('/api/shop/media/' + inserted.rows[0].id);
    }
    await client.query('UPDATE shop_products SET images=$2::jsonb,updated_at=now() WHERE id=$1', [savedId, JSON.stringify(media)]);
    await client.query(
      `INSERT INTO product_channel_listings(product_id,channel_id,external_product_id,external_sku,external_url,title,description,category,attributes,price,currency,stock_quantity,sync_status,last_synced_at,price_observed_at,availability_observed_at,last_source_snapshot)
       VALUES($1,'kaspi',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,'KZT',$10,'published',now(),now(),CASE WHEN $10::integer IS NULL THEN NULL ELSE now() END,$11::jsonb)
       ON CONFLICT(product_id,channel_id) DO UPDATE SET external_product_id=EXCLUDED.external_product_id,external_sku=EXCLUDED.external_sku,
       external_url=EXCLUDED.external_url,title=EXCLUDED.title,description=EXCLUDED.description,category=EXCLUDED.category,
       attributes=EXCLUDED.attributes,price=EXCLUDED.price,currency='KZT',stock_quantity=EXCLUDED.stock_quantity,
       sync_status='published',last_synced_at=now(),price_observed_at=now(),availability_observed_at=EXCLUDED.availability_observed_at,
       last_source_snapshot=EXCLUDED.last_source_snapshot,updated_at=now()`,
      [savedId, productId, item.sku, item.sourceUrl, title, details.description, category.rows[0].title, JSON.stringify(details.attributes),
        item.price, item.stockQuantity, JSON.stringify({ source: 'ACTIVE.xml', merchantId: MERCHANT_ID, ...item, ...details, imageCount: media.length })],
    );
    await client.query('COMMIT');
    return {
      productId: savedId, kaspiProductId: productId, sku: item.sku, title, brand,
      description: details.description, attributes: details.attributes, images: media,
      imageCount: media.length, price: item.price, stockQuantity: item.stockQuantity,
      categorySlug: category.rows[0].slug, categoryTitle: category.rows[0].title, sourceUrl: item.sourceUrl,
      imported: true,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getKaspiProductMedia = async (mediaId) => {
  if (!pool) return null;
  const result = await pool.query('SELECT mime_type,content,byte_size FROM shop_product_media WHERE id=$1 LIMIT 1', [mediaId]);
  return result.rows[0] || null;
};
