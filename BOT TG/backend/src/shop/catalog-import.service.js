import { createHash, randomUUID } from 'node:crypto';
import { pool } from './db.js';

const normalizeKey = (value) => String(value || '').trim().toLocaleLowerCase('ru-RU');
const parseJsonObject = (value) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }
  return {};
};
const parseList = (value) => {
  const candidates = Array.isArray(value)
    ? value.map((item) => typeof item === 'string' ? item : item?.url || item?.src)
    : typeof value === 'string' ? value.split(/[\\n,|;]/).map((item) => item.trim()) : [];
  return candidates.filter((item) => {
    try { return new URL(String(item)).protocol === 'https:'; } catch { return false; }
  });
};
const parsePrice = (value) => {
  if (value == null || value === '') return null;
  const cleaned = String(value).replace(/[^\d.,-]/g, '').replace(',', '.');
  const number = Number(cleaned);
  return Number.isFinite(number) && number > 0 ? number : null;
};
const parseIntegerOrNull = (value) => {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
};
const slugify = (value) => {
  const translit = String(value || '').toLocaleLowerCase('ru')
    .replace(/[а]/g,'a').replace(/[б]/g,'b').replace(/[в]/g,'v').replace(/[г]/g,'g')
    .replace(/[д]/g,'d').replace(/[её]/g,'e').replace(/[ж]/g,'zh').replace(/[з]/g,'z')
    .replace(/[и]/g,'i').replace(/[й]/g,'y').replace(/[к]/g,'k').replace(/[л]/g,'l')
    .replace(/[м]/g,'m').replace(/[н]/g,'n').replace(/[о]/g,'o').replace(/[п]/g,'p')
    .replace(/[р]/g,'r').replace(/[с]/g,'s').replace(/[т]/g,'t').replace(/[у]/g,'u')
    .replace(/[ф]/g,'f').replace(/[х]/g,'h').replace(/[ц]/g,'c').replace(/[ч]/g,'ch')
    .replace(/[ш]/g,'sh').replace(/[щ]/g,'sch').replace(/[ъь]/g,'').replace(/[ы]/g,'y')
    .replace(/[э]/g,'e').replace(/[ю]/g,'yu').replace(/[я]/g,'ya');
  return translit.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'product';
};
const normalizeUrl = (value) => {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || !(url.hostname === 'kaspi.kz' || url.hostname.endsWith('.kaspi.kz'))) return null;
    url.hash = '';
    url.search = '';
    return url.href.replace(/\/$/, '');
  } catch { return null; }
};
const externalIdFrom = (row, url) => {
  const explicit = row.source_external_id ?? row.externalId ?? row.external_id ?? row.productId ?? row.id ?? row.sku ?? row.vendorCode ?? row.vendor_code;
  if (explicit != null && String(explicit).trim()) return String(explicit).trim();
  const match = String(url || '').match(/-(\d{5,})(?:\/?$)/);
  return match?.[1] || null;
};


const decodeXml = (value) => String(value || '')
  .replace(/&#x([\da-f]+);/gi, (_m, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_m, code) => String.fromCodePoint(Number(code)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const xmlText = (source, tag) => {
  const match = source.match(new RegExp(String.raw`<${tag}(?:\s[^>]*)?>([\s\S]*?)<\/${tag}>`, 'i'));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, '').trim()) : '';
};

const xmlAttributes = (source) => Object.fromEntries(
  [...String(source || '').matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((match) => [match[1], decodeXml(match[2])]),
);

export const parseKaspiXmlFeed = (xml) => {
  if (typeof xml !== 'string' || !xml.trim()) throw new Error('XML feed is empty');
  if (xml.length > 5 * 1024 * 1024) throw new Error('XML feed exceeds 5 MB');
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('DOCTYPE and custom XML entities are not allowed');
  if (!/<kaspi_catalog\b/i.test(xml)) throw new Error('Invalid Kaspi XML: kaspi_catalog root not found');
  const merchantId = xmlText(xml, 'merchantid') || xmlText(xml, 'company');
  if (!merchantId) throw new Error('Kaspi merchantid/company is missing');
  const offers = [...xml.matchAll(/<offer\b([^>]*)>([\s\S]*?)<\/offer>/gi)];
  if (!offers.length) throw new Error('Kaspi XML contains no offers');
  const rows = offers.map((match) => {
    const attrs = xmlAttributes(match[1]);
    const body = match[2];
    const sku = String(attrs.sku || '').trim();
    const availabilityNodes = [...body.matchAll(/<availability\b([^>]*)\/?\s*>/gi)].map((item) => xmlAttributes(item[1]));
    const availableNodes = availabilityNodes.filter((item) => item.available === 'yes');
    const stockValues = availableNodes.map((item) => Number(item.stockCount)).filter((value) => Number.isFinite(value) && value >= 0);
    const stockQuantity = availableNodes.length
      ? (stockValues.length ? Math.round(stockValues.reduce((sum, value) => sum + value, 0)) : 0)
      : 0;
    const cityPrices = [...body.matchAll(/<cityprice\b([^>]*)>([\s\S]*?)<\/cityprice>/gi)].map((item) => ({
      attrs: xmlAttributes(item[1]), price: Number(decodeXml(item[2]).trim()),
    })).filter((item) => Number.isFinite(item.price) && item.price > 0);
    const selectedPrice = cityPrices.find((item) => item.attrs.cityId === '750000000') || cityPrices[0];
    return {
      source_external_id: sku ? `${merchantId}:${sku}` : '',
      sku,
      title: xmlText(body, 'model'),
      brand: xmlText(body, 'brand'),
      price: selectedPrice?.price ?? null,
      currency: 'KZT',
      stock_quantity: stockQuantity,
      availability: availableNodes.length > 0 ? 'yes' : 'no',
      pre_order: availabilityNodes.some((item) => String(item.preOrder || '0') !== '0'),
      store_ids: [...new Set(availabilityNodes.map((item) => item.storeId).filter(Boolean))],
      source_category: '',
      source_url: '',
      image_urls: [],
      attributes: {
        merchantId,
        kaspiSku: sku,
        availability: availabilityNodes,
        preOrder: availabilityNodes.map((item) => ({ storeId: item.storeId || null, preOrder: item.preOrder || '0' })),
        cityPrices,
        selectedCityId: selectedPrice?.attrs.cityId || null,
      },
      raw: { sku, model: xmlText(body, 'model'), brand: xmlText(body, 'brand'), availabilities: availabilityNodes, cityprices: cityPrices },
    };
  });
  const unique = new Set();
  for (const row of rows) {
    if (row.source_external_id && unique.has(row.source_external_id)) row.duplicate_in_feed = true;
    if (row.source_external_id) unique.add(row.source_external_id);
    if (row.duplicate_in_feed) row.raw.duplicate_in_feed = true;
  }
  return { merchantId, feedDate: xml.match(/<kaspi_catalog\b[^>]*\bdate="([^"]+)"/i)?.[1] || null, rows };
};

const normalizeRow = (row, rowNumber, categoryMap, categories) => {
  const title = String(row.title ?? row.name ?? '').trim();
  const sourceUrl = normalizeUrl(row.source_url ?? row.sourceUrl ?? row.url ?? row.href);
  const sourceExternalId = externalIdFrom(row, sourceUrl);
  const sourceCategory = String(row.source_category ?? row.category ?? row.category_title ?? '').trim();
  const explicitSlug = String(row.category_slug ?? row.categorySlug ?? '').trim();
  const mappedSlug = explicitSlug || categoryMap.get(normalizeKey(sourceCategory)) || '';
  const category = categories.find((item) => item.slug === mappedSlug)
    || categories.find((item) => normalizeKey(item.title) === normalizeKey(sourceCategory));
  const price = parsePrice(row.price ?? row.salePrice ?? row.sale_price);
  const currency = String(row.currency || 'KZT').toUpperCase();
  const images = parseList(row.image_urls ?? row.imageUrls ?? row.images ?? row.image_url ?? row.image);
  const attributes = parseJsonObject(row.attributes ?? row.attributes_json ?? row.specs ?? row.specifications);
  const stockQuantity = parseIntegerOrNull(row.stock_quantity ?? row.stockQuantity ?? row.stock);
  const noImageApproved = row.no_image_approved === true || String(row.no_image_approved).toLowerCase() === 'true';
  const errors = [];
  const warnings = [];

  if (!title) errors.push('missing_title');
  if (!sourceUrl) errors.push('missing_kaspi_product_url');
  if (!category) errors.push('category_unmapped');
  if (price == null) errors.push('missing_or_invalid_price');
  if (currency !== 'KZT') errors.push('unsupported_currency');
  if (!sourceExternalId && !sourceUrl) errors.push('missing_source_identity');
  if (!images.length && !noImageApproved) warnings.push('image_missing_requires_approval');
  if (!row.sku && !row.vendorCode) warnings.push('sku_missing');

  return {
    rowNumber,
    sourceExternalId,
    sourceUrl,
    sourceCategory,
    categoryId: category?.id || null,
    categoryTitle: category?.title || null,
    title,
    description: String(row.description || '').trim(),
    brand: String(row.brand || row.manufacturer || '').trim(),
    sku: String(row.sku || row.vendorCode || row.vendor_code || '').trim(),
    price,
    currency: currency === 'KZT' ? 'KZT' : currency,
    stockQuantity,
    images,
    attributes,
    noImageApproved,
    errors,
    warnings,
    raw: row,
  };
};

export const listCatalogImportBatches = async ({ limit = 50 } = {}) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const result = await pool.query(
    'SELECT id,source_platform,source_url,status,counts,operator,created_at,approved_at FROM catalog_import_batches ORDER BY created_at DESC LIMIT $1',
    [Math.min(100, Math.max(1, Number(limit) || 50))],
  );
  return result.rows;
};

export const getCatalogImportBatch = async (batchId) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const batch = await pool.query('SELECT * FROM catalog_import_batches WHERE id=$1 LIMIT 1', [batchId]);
  if (!batch.rows[0]) return null;
  const rows = await pool.query(
    'SELECT id,row_number,source_external_id,source_url,normalized_payload,action,errors,warnings,matched_product_id FROM catalog_import_rows WHERE batch_id=$1 ORDER BY row_number',
    [batchId],
  );
  return { ...batch.rows[0], rows: rows.rows };
};

export const listCatalogCategoryMappings = async () => {
  if (!pool) throw new Error('Catalog database is not configured');
  const result = await pool.query(
    'SELECT m.id,m.source_platform,m.source_category,m.category_id,c.title AS category_title,c.slug AS category_slug FROM catalog_category_mappings m JOIN shop_categories c ON c.id=m.category_id ORDER BY m.source_platform,m.source_category',
  );
  return result.rows;
};

export const saveCatalogCategoryMapping = async ({ sourcePlatform = 'kaspi', sourceCategory, categorySlug }) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const sourceKey = normalizeKey(sourceCategory);
  if (!sourceKey || !categorySlug) throw new Error('sourceCategory and categorySlug are required');
  const result = await pool.query(
    `INSERT INTO catalog_category_mappings(source_platform,source_category,category_id)
     SELECT $1,$2,id FROM shop_categories WHERE slug=$3 AND is_active=true
     ON CONFLICT(source_platform,source_category) DO UPDATE SET category_id=EXCLUDED.category_id,updated_at=now()
     RETURNING id,source_platform,source_category,category_id`,
    [sourcePlatform, sourceKey, categorySlug],
  );
  if (!result.rows[0]) throw new Error('Target category not found');
  return result.rows[0];
};

export const createCatalogImportPreview = async ({ sourcePlatform = 'kaspi', sourceUrl = null, rows = [], categoryMappings = {}, operator = 'admin' }) => {
  if (!pool) throw new Error('Catalog database is not configured');
  if (sourcePlatform !== 'kaspi') throw new Error('Only Kaspi source is supported in P0');
  if (!Array.isArray(rows) || !rows.length) throw new Error('rows must be a non-empty array');
  if (rows.length > 5000) throw new Error('Maximum 5000 rows per import preview');

  const [categoryResult, mappingResult] = await Promise.all([
    pool.query('SELECT id,title,slug FROM shop_categories WHERE is_active=true'),
    pool.query('SELECT source_category,category_id FROM catalog_category_mappings WHERE source_platform=$1', [sourcePlatform]),
  ]);
  const categories = categoryResult.rows;
  const categoryMap = new Map(mappingResult.rows.map((item) => [item.source_category, categories.find((c) => c.id === item.category_id)?.slug || '']));
  for (const [key, value] of Object.entries(categoryMappings || {})) categoryMap.set(normalizeKey(key), String(value || '').trim());

  const batchId = `imp_${randomUUID()}`;
  const normalized = rows.map((row, index) => normalizeRow(row || {}, index + 1, categoryMap, categories));
  const seen = new Set();
  const counts = { total: normalized.length, create: 0, update: 0, unchanged: 0, duplicate: 0, invalid: 0, warnings: 0 };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO catalog_import_batches(id,source_platform,source_url,status,counts,operator) VALUES($1,$2,$3,\'preview\',$4::jsonb,$5)',
      [batchId, sourcePlatform, sourceUrl, JSON.stringify(counts), operator],
    );
    for (const item of normalized) {
      let action = item.errors.length ? 'invalid' : 'create';
      let matchedProductId = null;
      const identity = item.sourceExternalId ? `id:${item.sourceExternalId}` : `url:${item.sourceUrl}`;
      if (item.raw?.duplicate_in_feed || (!item.errors.length && seen.has(identity))) {
        action = 'duplicate';
        item.errors.push('duplicate_in_import_file');
      } else if (!item.errors.length) {
        seen.add(identity);
        const existing = await client.query(
          `SELECT p.id FROM product_channel_listings l
           JOIN shop_products p ON p.id=l.product_id
           WHERE l.channel_id='kaspi' AND (
             ($1::text IS NOT NULL AND l.external_product_id=$1)
             OR ($2::text IS NOT NULL AND l.external_url=$2)
           ) LIMIT 1`,
          [item.sourceExternalId, item.sourceUrl],
        );
        if (existing.rows[0]) {
          action = 'update';
          matchedProductId = existing.rows[0].id;
        }
      }
      counts[action] = (counts[action] || 0) + 1;
      if (item.warnings.length) counts.warnings += 1;
      await client.query(
        `INSERT INTO catalog_import_rows(batch_id,row_number,source_external_id,source_url,normalized_payload,action,errors,warnings,matched_product_id)
         VALUES($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,$8::jsonb,$9)`,
        [batchId, item.rowNumber, item.sourceExternalId, item.sourceUrl, JSON.stringify(item), action, JSON.stringify(item.errors), JSON.stringify(item.warnings), matchedProductId],
      );
    }
    await client.query('UPDATE catalog_import_batches SET counts=$2::jsonb WHERE id=$1', [batchId, JSON.stringify(counts)]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return getCatalogImportBatch(batchId);
};

export const approveCatalogImportBatch = async (batchId, { operator = 'admin' } = {}) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batchResult = await client.query('SELECT * FROM catalog_import_batches WHERE id=$1 FOR UPDATE', [batchId]);
    const batch = batchResult.rows[0];
    if (!batch) throw new Error('Import batch not found');
    if (batch.status !== 'preview') throw new Error('Only a preview batch can be approved');
    const rowResult = await client.query('SELECT * FROM catalog_import_rows WHERE batch_id=$1 ORDER BY row_number FOR UPDATE', [batchId]);
    if (String(batch.source_url || '').startsWith('kaspi-feed://')) {
      const counts = await approveKaspiXmlImportBatch(client, batch, rowResult, operator);
      await client.query('COMMIT');
      return getCatalogImportBatch(batchId);
    }
    let imported = 0, updated = 0, skipped = 0;
    for (const record of rowResult.rows) {
      const item = record.normalized_payload || {};
      const errors = Array.isArray(record.errors) ? record.errors : [];
      if (!['create','update'].includes(record.action) || errors.length || (!item.images?.length && !item.noImageApproved)) {
        skipped += 1;
        await client.query('UPDATE catalog_import_rows SET action=\'skipped\',errors=CASE WHEN jsonb_array_length(errors)=0 THEN \'["image_missing_requires_approval"]\'::jsonb ELSE errors END WHERE id=$1', [record.id]);
        continue;
      }
      const category = await client.query('SELECT id FROM shop_categories WHERE id=$1 AND is_active=true', [item.categoryId]);
      if (!category.rows[0]) {
        skipped += 1;
        await client.query('UPDATE catalog_import_rows SET action=\'skipped\',errors=\'["category_unmapped"]\'::jsonb WHERE id=$1', [record.id]);
        continue;
      }
      const existingId = record.matched_product_id;
      const externalKey = item.sourceExternalId || createHash('sha256').update(item.sourceUrl).digest('hex').slice(0, 20);
      const productId = existingId || `kaspi_${String(externalKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`;
      const slug = existingId
        ? (await client.query('SELECT slug FROM shop_products WHERE id=$1', [existingId])).rows[0]?.slug || `${slugify(item.title)}-${slugify(externalKey).slice(-16)}`
        : `${slugify(item.title)}-${slugify(externalKey).slice(-16)}`;
      const productResult = await client.query(
        `INSERT INTO shop_products(id,category_id,title,slug,sku,description,brand,specs,tags,images,is_active,is_demo,source,publication_status,no_image_approved)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'[]'::jsonb,$9::jsonb,true,false,'kaspi','published',$10)
         ON CONFLICT(id) DO UPDATE SET category_id=EXCLUDED.category_id,title=EXCLUDED.title,sku=EXCLUDED.sku,description=EXCLUDED.description,brand=EXCLUDED.brand,specs=EXCLUDED.specs,images=EXCLUDED.images,is_active=true,is_demo=false,source='kaspi',publication_status='published',no_image_approved=EXCLUDED.no_image_approved,updated_at=now()
         RETURNING id`,
        [productId, item.categoryId, item.title, slug, item.sku || null, item.description || null, item.brand || null, JSON.stringify(item.attributes || {}), JSON.stringify(item.images || []), item.noImageApproved === true],
      );
      const listingResult = await client.query(
        `INSERT INTO product_channel_listings(product_id,channel_id,external_product_id,external_sku,external_url,title,description,category,attributes,price,currency,stock_quantity,sync_status,last_synced_at,price_observed_at,availability_observed_at,last_source_snapshot)
         VALUES($1,'kaspi',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,'published',now(),now(),CASE WHEN $11::integer IS NULL THEN NULL ELSE now() END,$12::jsonb)
         ON CONFLICT(product_id,channel_id) DO UPDATE SET external_product_id=EXCLUDED.external_product_id,external_sku=EXCLUDED.external_sku,external_url=EXCLUDED.external_url,title=EXCLUDED.title,description=EXCLUDED.description,category=EXCLUDED.category,attributes=EXCLUDED.attributes,price=EXCLUDED.price,currency=EXCLUDED.currency,stock_quantity=EXCLUDED.stock_quantity,sync_status='published',last_synced_at=now(),price_observed_at=now(),availability_observed_at=EXCLUDED.availability_observed_at,last_source_snapshot=EXCLUDED.last_source_snapshot,updated_at=now()
         RETURNING id,price,currency,stock_quantity`,
        [productResult.rows[0].id, item.sourceExternalId, item.sku || null, item.sourceUrl, item.title, item.description || null, item.sourceCategory || item.categoryTitle, JSON.stringify(item.attributes || {}), item.price, item.currency || 'KZT', item.stockQuantity, JSON.stringify(item.raw || item)],
      );
      await client.query(
        'INSERT INTO product_source_observations(listing_id,import_batch_id,price,currency,stock_quantity,snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',
        [listingResult.rows[0].id, batchId, item.price, item.currency || 'KZT', item.stockQuantity, JSON.stringify(item.raw || item)],
      );
      await client.query('UPDATE catalog_import_rows SET action=\'imported\',matched_product_id=$2 WHERE id=$1', [record.id, productResult.rows[0].id]);
      if (record.action === 'update') updated += 1;
      else imported += 1;
    }
    const counts = { ...(batch.counts || {}), imported, updated, skipped };
    const status = skipped ? 'approved_with_warnings' : 'approved';
    await client.query('UPDATE catalog_import_batches SET status=$2,counts=$3::jsonb,operator=$4,approved_at=now() WHERE id=$1', [batchId, status, JSON.stringify(counts), operator]);
    await client.query('COMMIT');
    return getCatalogImportBatch(batchId);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};


// Dedicated P0 path for the seller's Kaspi XML feed. It deliberately does not
// require product URLs, categories or images because those fields are absent
// from ACTIVE.xml. Existing curated product content is never overwritten.
export const createKaspiXmlImportPreview = async ({ parsed, sourceUrl = null, operator = 'admin' }) => {
  if (!pool) throw new Error('Catalog database is not configured');
  if (!parsed?.merchantId || !Array.isArray(parsed.rows) || !parsed.rows.length) throw new Error('Parsed Kaspi feed is empty');
  if (parsed.rows.length > 5000) throw new Error('Maximum 5000 rows per import preview');

  const batchId = `imp_${randomUUID()}`;
  const client = await pool.connect();
  const counts = { total: parsed.rows.length, create: 0, update: 0, duplicate: 0, invalid: 0, warnings: 0 };
  try {
    await client.query('BEGIN');
    await client.query(
      "INSERT INTO catalog_import_batches(id,source_platform,source_url,status,counts,operator) VALUES($1,'kaspi',$2,'preview',$3::jsonb,$4)",
      [batchId, sourceUrl || `kaspi-feed://${parsed.merchantId}/${parsed.feedDate || 'undated'}`, JSON.stringify(counts), operator],
    );
    const seen = new Set();
    for (let index = 0; index < parsed.rows.length; index += 1) {
      const row = parsed.rows[index] || {};
      const errors = [];
      const warnings = [];
      const sku = String(row.sku || '').trim();
      const title = String(row.title || '').trim();
      const price = parsePrice(row.price);
      const stockQuantity = parseIntegerOrNull(row.stock_quantity);
      const identity = String(row.source_external_id || '').trim();
      if (!sku || !identity) errors.push('missing_sku');
      if (!title) errors.push('missing_title');
      if (price == null) errors.push('missing_or_invalid_price');
      if (stockQuantity == null) errors.push('missing_or_invalid_stock');
      if (!row.store_ids?.length) warnings.push('store_id_missing');
      let action = errors.length ? 'invalid' : 'create';
      let matchedProductId = null;
      if (identity && seen.has(identity)) {
        action = 'duplicate';
        errors.push('duplicate_in_import_file');
      } else {
        if (identity) seen.add(identity);
        if (!errors.length && identity) {
          const existing = await client.query(
            `SELECT p.id FROM product_channel_listings l
             JOIN shop_products p ON p.id=l.product_id
             WHERE l.channel_id='kaspi' AND l.external_product_id=$1
             LIMIT 1`,
            [identity],
          );
          if (existing.rows[0]) {
            action = 'update';
            matchedProductId = existing.rows[0].id;
          }
        }
      }
      counts[action] = (counts[action] || 0) + 1;
      if (warnings.length) counts.warnings += 1;
      const normalized = {
        rowNumber: index + 1, sourceExternalId: identity, sourceUrl: null,
        merchantId: parsed.merchantId, sku, title, brand: String(row.brand || '').trim(),
        price, currency: 'KZT', stockQuantity, availability: row.availability === 'yes',
        preOrder: row.pre_order === true, storeIds: row.store_ids || [],
        attributes: row.attributes || {}, raw: row.raw || row, errors, warnings,
      };
      await client.query(
        `INSERT INTO catalog_import_rows(batch_id,row_number,source_external_id,source_url,normalized_payload,action,errors,warnings,matched_product_id)
         VALUES($1,$2,$3,NULL,$4::jsonb,$5,$6::jsonb,$7::jsonb,$8)`,
        [batchId, index + 1, identity || null, JSON.stringify(normalized), action, JSON.stringify(errors), JSON.stringify(warnings), matchedProductId],
      );
    }
    await client.query('UPDATE catalog_import_batches SET counts=$2::jsonb WHERE id=$1', [batchId, JSON.stringify(counts)]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return getCatalogImportBatch(batchId);
};

const approveKaspiXmlImportBatch = async (client, batch, rowResult, operator) => {
  const merchantId = String(batch.source_url || '').match(/^kaspi-feed:\/\/([^/]+)/)?.[1];
  if (!merchantId) throw new Error('Kaspi merchant identity is missing from this batch');
  const validRows = rowResult.rows.filter((record) => ['create', 'update'].includes(record.action) && !(record.errors || []).length);
  if (!validRows.length) throw new Error('No valid Kaspi XML rows to import');
  const importedSkus = rowResult.rows.map((record) => record.source_external_id).filter(Boolean);
  let imported = 0, updated = 0, skipped = rowResult.rows.length - validRows.length;
  for (const record of validRows) {
    const item = record.normalized_payload || {};
    const externalKey = String(item.sourceExternalId || '');
    const sku = String(item.sku || '');
    if (!externalKey || !sku || !item.title || item.price == null || item.stockQuantity == null) {
      skipped += 1;
      await client.query("UPDATE catalog_import_rows SET action='skipped',errors='[\"required_field_missing\"]'::jsonb WHERE id=$1", [record.id]);
      continue;
    }
    let productId = record.matched_product_id;
    if (!productId) {
      const found = await client.query(
        "SELECT p.id FROM product_channel_listings l JOIN shop_products p ON p.id=l.product_id WHERE l.channel_id='kaspi' AND (l.external_product_id=$1 OR (l.external_product_id IS NULL AND l.external_sku=$2)) LIMIT 1 FOR UPDATE OF p",
        [externalKey, sku],
      );
      productId = found.rows[0]?.id || null;
    }
    if (!productId) {
      const categoryResult = await client.query(
        "INSERT INTO shop_categories(id,title,slug,is_active) VALUES($1,'Без категории','bez-kategorii',true) ON CONFLICT(slug) DO UPDATE SET is_active=true RETURNING id",
        [`cat_${createHash('sha1').update('bez-kategorii').digest('hex').slice(0,16)}`],
      );
      const safeSku = sku.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 70);
      productId = `kaspi_${createHash('sha256').update(externalKey).digest('hex').slice(0,32)}`;
      const slug = `kaspi-${safeSku.toLowerCase()}-${createHash('sha1').update(externalKey).digest('hex').slice(0,8)}`;
      await client.query(
        `INSERT INTO shop_products(id,category_id,title,slug,sku,description,brand,specs,tags,images,is_active,is_demo,source,publication_status,no_image_approved)
         VALUES($1,$2,$3,$4,$5,NULL,$6,$7::jsonb,'[]'::jsonb,'[]'::jsonb,true,false,'kaspi','published',true)
         ON CONFLICT(id) DO NOTHING`,
        [productId, categoryResult.rows[0].id, item.title, slug, sku, item.brand || null, JSON.stringify(item.attributes || {})],
      );
      imported += 1;
    } else {
      // A SKU present again in the full feed is active again. Curated content stays untouched.
      await client.query('UPDATE shop_products SET is_active=true,updated_at=now() WHERE id=$1', [productId]);
      updated += 1;
    }
    const listing = await client.query(
      `INSERT INTO product_channel_listings(product_id,channel_id,external_product_id,external_sku,external_url,title,description,category,attributes,price,currency,stock_quantity,sync_status,last_synced_at,price_observed_at,availability_observed_at,last_source_snapshot)
       VALUES($1,'kaspi',$2,$3,NULL,$4,NULL,NULL,$5::jsonb,$6,'KZT',$7,$8,now(),now(),now(),$9::jsonb)
       ON CONFLICT(product_id,channel_id) DO UPDATE SET
         external_product_id=EXCLUDED.external_product_id,
         external_sku=EXCLUDED.external_sku,
         price=EXCLUDED.price,
         currency='KZT',
         stock_quantity=EXCLUDED.stock_quantity,
         sync_status=EXCLUDED.sync_status,
         last_synced_at=now(),
         price_observed_at=now(),
         availability_observed_at=now(),
         last_source_snapshot=EXCLUDED.last_source_snapshot,
         updated_at=now()
       RETURNING id`,
      [productId, externalKey, sku, item.title, JSON.stringify({ ...(item.attributes || {}), availability: item.availability, preOrder: item.preOrder, storeIds: item.storeIds }), item.price, 'published', JSON.stringify(item.raw || item)],
    );
    await client.query(
      'INSERT INTO product_source_observations(listing_id,import_batch_id,price,currency,stock_quantity,snapshot) VALUES($1,$2,$3,\'KZT\',$4,$5::jsonb)',
      [listing.rows[0].id, batch.id, item.price, item.stockQuantity, JSON.stringify(item.raw || item)],
    );
    await client.query("UPDATE catalog_import_rows SET action='imported',matched_product_id=$2 WHERE id=$1", [record.id, productId]);
  }

  // Only products belonging to this merchant are considered. Missing feed rows are
  // deactivated, never deleted; their descriptions/images and audit history remain.
  const missing = await client.query(
    `UPDATE shop_products p SET is_active=false,updated_at=now()
     FROM product_channel_listings l
     WHERE l.product_id=p.id AND l.channel_id='kaspi'
       AND split_part(l.external_product_id,':',1)=$1
       AND NOT (l.external_product_id = ANY($2::text[]))
     RETURNING p.id`,
    [merchantId, importedSkus],
  );
  const counts = { ...(batch.counts || {}), imported, updated, skipped, deactivatedMissing: missing.rowCount };
  await client.query(
    "UPDATE catalog_import_batches SET status=$2,counts=$3::jsonb,operator=$4,approved_at=now() WHERE id=$1",
    [batch.id, skipped ? 'approved_with_warnings' : 'approved', JSON.stringify(counts), operator],
  );
  return counts;
};
