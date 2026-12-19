import { createHash, randomUUID } from 'node:crypto';
import { pool } from './db.js';
import { discoverKaspiMerchantOffers } from './integrations/kaspi/public-client.js';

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
  const explicit = row.source_external_id ?? row.externalId ?? row.external_id ?? row.productId ?? row.id;
  if (explicit != null && String(explicit).trim()) return String(explicit).trim();
  const match = String(url || '').match(/-(\d{5,})(?:\/?$)/);
  return match?.[1] || null;
};

const expectedKaspiMerchantId = () => '398005';

export const createKaspiJobPreviewBatchId = ({ jobId, page, productOffset } = {}) => {
  const normalizedJobId = String(jobId || '').trim();
  if (!normalizedJobId || !Number.isInteger(page) || page < 0
    || !Number.isInteger(productOffset) || productOffset < 0) {
    throw new Error('A valid jobId, page and productOffset are required for a Kaspi preview batch ID');
  }
  const cursorKey = `${normalizedJobId}:${page}:${productOffset}`;
  return `imp_kaspi_job_${createHash('sha256').update(cursorKey).digest('hex').slice(0, 40)}`;
};

export const validateKaspiImportRow = (row = {}, merchantId = expectedKaspiMerchantId()) => {
  const rawOffer = row.rawOffer && typeof row.rawOffer === 'object' ? row.rawOffer : null;
  const actualMerchantId = String(row.merchantId ?? row.merchant_id ?? rawOffer?.merchantId ?? rawOffer?.merchant_id ?? '').trim();
  const merchantSku = String(row.merchantSku ?? row.merchant_sku ?? '').trim();
  const rawMerchantId = String(rawOffer?.merchantId ?? rawOffer?.merchant_id ?? '').trim();
  const rawMerchantSku = String(rawOffer?.merchantSku ?? rawOffer?.merchant_sku ?? '').trim();
  const kaspiProductId = String(row.kaspiProductId ?? row.productId ?? row.product_id ?? row.id ?? '').trim();
  const errors = [];
  if (actualMerchantId !== String(merchantId).trim() || rawMerchantId !== String(merchantId).trim()) errors.push('kaspi_merchant_mismatch');
  if (row.ownershipVerified !== true) errors.push('kaspi_ownership_not_verified');
  if (!rawOffer) errors.push('kaspi_raw_offer_missing');
  if (!merchantSku || !rawMerchantSku || merchantSku !== rawMerchantSku) errors.push('kaspi_merchant_sku_missing_or_mismatch');
  if (!kaspiProductId) errors.push('kaspi_product_id_missing');
  return { valid: errors.length === 0, errors, merchantId: actualMerchantId, merchantSku, kaspiProductId };
};

const normalizeRow = (row, rowNumber, categoryMap, categories, sourcePlatform = 'kaspi') => {
  const title = String(row.title ?? row.name ?? '').trim();
  const sourceUrl = normalizeUrl(row.source_url ?? row.sourceUrl ?? row.url ?? row.href);
  const kaspiIdentity = validateKaspiImportRow(row);
  const sourceExternalId = sourcePlatform === 'kaspi' ? (kaspiIdentity.kaspiProductId || externalIdFrom(row, sourceUrl)) : externalIdFrom(row, sourceUrl);
  const rawSourceCategory = row.source_category ?? row.category ?? row.category_title ?? '';
  const sourceCategory = Array.isArray(rawSourceCategory)
    ? rawSourceCategory.map((part) => String(part || '').trim()).filter(Boolean).join(' > ')
    : String(rawSourceCategory).trim();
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

  if (sourcePlatform === 'kaspi') errors.push(...kaspiIdentity.errors);
  if (!title) errors.push('missing_title');
  if (!sourceUrl) errors.push('invalid_kaspi_product_url');
  if (!category) errors.push('category_unmapped');
  if (price == null) errors.push('missing_or_invalid_price');
  if (currency !== 'KZT') errors.push('unsupported_currency');
  if (!sourceExternalId && !sourceUrl) errors.push('missing_source_identity');
  if (!images.length && !noImageApproved) warnings.push('image_missing_requires_approval');
  if (sourcePlatform === 'kaspi' ? !kaspiIdentity.merchantSku : (!row.sku && !row.vendorCode)) warnings.push('sku_missing');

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
    sku: sourcePlatform === 'kaspi' ? kaspiIdentity.merchantSku : String(row.sku || row.vendorCode || row.vendor_code || '').trim(),
    merchantId: sourcePlatform === 'kaspi' ? kaspiIdentity.merchantId : null,
    merchantSku: sourcePlatform === 'kaspi' ? kaspiIdentity.merchantSku : null,
    kaspiProductId: sourcePlatform === 'kaspi' ? kaspiIdentity.kaspiProductId : null,
    ownershipVerified: sourcePlatform === 'kaspi' && row.ownershipVerified === true,
    rawOffer: sourcePlatform === 'kaspi' ? row.rawOffer : null,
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

export const createCatalogImportPreview = async ({ sourcePlatform = 'kaspi', sourceUrl = null, rows = [], categoryMappings = {}, operator = 'admin', batchId: requestedBatchId = null }) => {
  if (!pool) throw new Error('Catalog database is not configured');
  if (sourcePlatform !== 'kaspi') throw new Error('Only Kaspi source is supported in P0');
  if (!Array.isArray(rows) || !rows.length) throw new Error('rows must be a non-empty array');
  if (rows.length > 1400) throw new Error('Maximum 1400 rows per import preview');

  const [categoryResult, mappingResult] = await Promise.all([
    pool.query('SELECT id,title,slug FROM shop_categories WHERE is_active=true'),
    pool.query('SELECT source_category,category_id FROM catalog_category_mappings WHERE source_platform=$1', [sourcePlatform]),
  ]);
  const categories = categoryResult.rows;
  const categoryMap = new Map(mappingResult.rows.map((item) => [item.source_category, categories.find((c) => c.id === item.category_id)?.slug || '']));
  for (const [key, value] of Object.entries(categoryMappings || {})) categoryMap.set(normalizeKey(key), String(value || '').trim());

  const batchId = requestedBatchId == null ? `imp_${randomUUID()}` : String(requestedBatchId).trim();
  if (!/^imp_[a-zA-Z0-9_-]{8,120}$/.test(batchId)) throw new Error('Invalid import batch id');
  const normalized = rows.map((row, index) => normalizeRow(row || {}, index + 1, categoryMap, categories, sourcePlatform));
  const seen = new Set();
  const counts = { total: normalized.length, create: 0, update: 0, unchanged: 0, duplicate: 0, invalid: 0, warnings: 0 };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const insertedBatch = await client.query(
      "INSERT INTO catalog_import_batches(id,source_platform,source_url,status,counts,operator) VALUES($1,$2,$3,'preview',$4::jsonb,$5) ON CONFLICT(id) DO NOTHING RETURNING id",
      [batchId, sourcePlatform, sourceUrl, JSON.stringify(counts), operator],
    );
    if (!insertedBatch.rows[0]) {
      await client.query('ROLLBACK');
      const existingBatch = await getCatalogImportBatch(batchId);
      if (!existingBatch) throw new Error('Idempotent import batch exists but could not be loaded');
      return existingBatch;
    }
    for (const item of normalized) {
      let action = item.errors.length ? 'invalid' : 'create';
      let matchedProductId = null;
      const identity = item.sourceExternalId ? `id:${item.sourceExternalId}` : `url:${item.sourceUrl}`;
      if (!item.errors.length && seen.has(identity)) {
        action = 'duplicate';
        item.errors.push('duplicate_in_import_file');
      } else if (!item.errors.length) {
        seen.add(identity);
        const existing = await client.query(
          `SELECT p.id FROM product_channel_listings l
           JOIN shop_products p ON p.id=l.product_id
           WHERE l.channel_id='kaspi' AND l.last_source_snapshot->>'merchantId'=$3 AND (
             ($1::text IS NOT NULL AND l.external_product_id=$1)
             OR ($2::text IS NOT NULL AND l.external_url=$2)
             OR ($4::text IS NOT NULL AND l.external_sku=$4)
           ) LIMIT 1`,
          [item.sourceExternalId, item.sourceUrl, item.merchantId, item.merchantSku],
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
    let imported = 0, updated = 0, skipped = 0;
    for (const record of rowResult.rows) {
      const item = record.normalized_payload || {};
      const errors = Array.isArray(record.errors) ? record.errors : [];
      const kaspiIdentity = validateKaspiImportRow(item);
      if (!kaspiIdentity.valid) {
        skipped += 1;
        await client.query('UPDATE catalog_import_rows SET action=\'skipped\',errors=$2::jsonb WHERE id=$1', [record.id, JSON.stringify([...errors, ...kaspiIdentity.errors])]);
        continue;
      }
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
        [productResult.rows[0].id, item.sourceExternalId, item.merchantSku || null, item.sourceUrl, item.title, item.description || null, item.sourceCategory || item.categoryTitle, JSON.stringify(item.attributes || {}), item.price, item.currency || 'KZT', item.stockQuantity, JSON.stringify(item.raw || item)],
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


export const createKaspiCatalogImportJob = async ({ limit = 10, includeDetails = true, operator = 'admin' } = {}) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const maxLimit = includeDetails ? 10 : 12;
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    throw new Error('limit must be between 1 and ' + maxLimit);
  }
  const id = `kaspi_job_${randomUUID()}`;
  const result = await pool.query(
    `INSERT INTO kaspi_catalog_import_jobs
      (id,merchant_id,city_id,status,next_page,product_offset,sample_limit,include_details,stats)
     VALUES($1,'398005','750000000','ready',0,0,$2,$3,$4::jsonb)
     RETURNING *`,
    [id, limit, includeDetails, JSON.stringify({ operator })],
  );
  return result.rows[0];
};

export const getKaspiCatalogImportJob = async (jobId) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const result = await pool.query(
    'SELECT * FROM kaspi_catalog_import_jobs WHERE id=$1 LIMIT 1',
    [String(jobId || '')],
  );
  return result.rows[0] || null;
};

export const listKaspiCatalogImportJobs = async ({ limit = 20 } = {}) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const safeLimit = Math.min(50, Math.max(1, Number.isInteger(limit) ? limit : 20));
  const result = await pool.query(
    `SELECT id,merchant_id,city_id,status,next_page,product_offset,sample_limit,
            include_details,retry_at,lease_expires_at,last_batch_id,stats,last_error,
            created_at,updated_at,completed_at
     FROM kaspi_catalog_import_jobs
     ORDER BY updated_at DESC
     LIMIT $1`,
    [safeLimit],
  );
  return result.rows;
};

export const runKaspiCatalogImportJob = async (jobId, { operator = 'admin' } = {}) => {
  if (!pool) throw new Error('Catalog database is not configured');
  const claimed = await pool.query(
    `UPDATE kaspi_catalog_import_jobs
     SET status='running',last_error=NULL,lease_expires_at=now() + interval '15 minutes',updated_at=now()
     WHERE id=$1 AND (
       (status IN ('ready','waiting_rate_limit') AND (retry_at IS NULL OR retry_at <= now()))
       OR (status='running' AND lease_expires_at < now())
     )
     RETURNING *`,
    [String(jobId || '')],
  );
  if (!claimed.rows[0]) {
    const existing = await getKaspiCatalogImportJob(jobId);
    if (!existing) throw new Error('Kaspi import job not found');
    const error = new Error(existing.status === 'running'
      ? 'Kaspi import job is already running'
      : existing.status === 'completed'
        ? 'Kaspi import job is already completed'
        : existing.retry_at && new Date(existing.retry_at) > new Date()
          ? 'Kaspi retry cooldown has not expired'
          : 'Kaspi import job cannot be resumed from its current status');
    if (existing.status === 'waiting_rate_limit' && existing.retry_at) {
      error.status = 429;
      error.retryAt = existing.retry_at;
      error.retryAfterMs = Math.max(0, new Date(existing.retry_at).getTime() - Date.now());
    }
    throw error;
  }

  const job = claimed.rows[0];
  try {
    const batch = await createKaspiCatalogImportPreview({
      limit: Number(job.sample_limit),
      page: Number(job.next_page),
      productOffset: Number(job.product_offset),
      includeDetails: job.include_details === true,
      operator,
      batchId: createKaspiJobPreviewBatchId({ jobId: job.id, page: Number(job.next_page), productOffset: Number(job.product_offset) }),
    });
    const cursor = batch.discovery.nextCursor;
    const status = batch.discovery.hasMore ? 'ready' : 'completed';
    const updated = await pool.query(
      `UPDATE kaspi_catalog_import_jobs
       SET status=$2,next_page=$3,product_offset=$4,last_batch_id=$5,
           retry_at=NULL,lease_expires_at=NULL,stats=$6::jsonb,updated_at=now(),
           completed_at=CASE WHEN $2='completed' THEN now() ELSE NULL END
       WHERE id=$1 RETURNING *`,
      [job.id, status, cursor.page, cursor.productOffset, batch.id, JSON.stringify({
        operator,
        catalogTotal: batch.discovery.catalogTotal,
        pageSize: batch.discovery.pageSize,
        verifiedOffers: batch.discovery.verifiedOffers,
        lastBatchId: batch.id,
      })],
    );
    return { job: updated.rows[0], batch };
  } catch (error) {
    if (error.emptyDiscovery) {
      const cursor = error.emptyDiscovery.resume;
      const status = error.emptyDiscovery.hasMore ? 'ready' : 'completed';
      const updated = await pool.query(
        `UPDATE kaspi_catalog_import_jobs
         SET status=$2,next_page=$3,product_offset=$4,lease_expires_at=NULL,
             stats=$5::jsonb,updated_at=now(),
             completed_at=CASE WHEN $2='completed' THEN now() ELSE NULL END
         WHERE id=$1 RETURNING *`,
        [job.id, status, cursor.page, cursor.productOffset, JSON.stringify({
          operator,
          catalogTotal: error.emptyDiscovery.catalogTotal,
          pageSize: error.emptyDiscovery.pageSize,
          productsSeen: error.emptyDiscovery.productsSeen,
          rejected: error.emptyDiscovery.rejected,
          lastBatchId: job.last_batch_id,
        })],
      );
      return { job: updated.rows[0], batch: null, message: 'No verified offers in this segment; checkpoint advanced safely.' };
    }
    if (error.status === 429 && error.resume) {
      const retryAt = error.retryAt || new Date(Date.now() + (error.retryAfterMs || 60000)).toISOString();
      await pool.query(
        `UPDATE kaspi_catalog_import_jobs
         SET status='waiting_rate_limit',next_page=$2,product_offset=$3,
             retry_at=$4,lease_expires_at=NULL,last_error=$5,updated_at=now()
         WHERE id=$1`,
        [job.id, error.resume.page, error.resume.productOffset, retryAt, error.message],
      );
      error.jobId = job.id;
    } else {
      await pool.query(
        `UPDATE kaspi_catalog_import_jobs SET status='failed',lease_expires_at=NULL,last_error=$2,updated_at=now() WHERE id=$1`,
        [job.id, String(error.message || 'Kaspi import job failed').slice(0, 1000)],
      );
    }
    throw error;
  }
};


/**
 * Server-side only entry point: data is fetched from Kaspi here, never accepted
 * from a browser payload. The public preview endpoint must call this function.
 */
export const createKaspiCatalogImportPreview = async ({ limit = 10, page = 0, productOffset = 0, operator = 'admin', includeDetails = true, batchId = null } = {}) => {
  const maxLimit = includeDetails ? 10 : 12;
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) throw new Error('limit must be between 1 and ' + maxLimit + ' for resumable Kaspi page previews');
  if (!Number.isInteger(page) || page < 0 || page > 1000) throw new Error('page must be between 0 and 1000');
  if (!Number.isInteger(productOffset) || productOffset < 0 || productOffset > 100) throw new Error('productOffset must be between 0 and 100');
  const snapshot = await discoverKaspiMerchantOffers({ limit, page, productOffset, includeDetails });
  if (snapshot.rateLimited) {
    const error = new Error('Kaspi rate limit reached; no partial import preview was created. Resume from the supplied cursor after the indicated wait.');
    error.status = 429;
    error.retryAfterMs = snapshot.retryAfterMs;
    error.retryAt = snapshot.retryAt;
    error.resume = snapshot.resume;
    throw error;
  }
  if (!snapshot.offers.length) {
    const error = new Error('Kaspi returned no verified REZO offers for this preview');
    error.emptyDiscovery = {
      resume: snapshot.resume,
      catalogTotal: snapshot.catalogTotal,
      pageSize: snapshot.pageSize,
      hasMore: (snapshot.resume?.page ?? (snapshot.page + snapshot.pagesFetched)) < Math.ceil(snapshot.catalogTotal / snapshot.pageSize),
      productsSeen: snapshot.productsSeen,
      rejected: snapshot.rejected,
    };
    throw error;
  }
  for (const row of snapshot.offers) {
    if (row.merchantId !== '398005' || row.ownershipVerified !== true
      || String(row.rawOffer?.merchantId || '') !== '398005'
      || !row.merchantSku || String(row.rawOffer?.merchantSku || '') !== row.merchantSku) {
      throw new Error('Kaspi server-side ownership verification failed; preview blocked');
    }
  }
  const batch = await createCatalogImportPreview({
    sourcePlatform: 'kaspi',
    sourceUrl: 'https://kaspi.kz/shop/m/398005/products',
    rows: snapshot.offers,
    operator,
    batchId,
  });
  return {
    ...batch,
    discovery: {
      merchantId: snapshot.merchantId,
      cityId: snapshot.cityId,
      catalogTotal: snapshot.catalogTotal,
      page: snapshot.page,
      productOffset: snapshot.resume?.productOffset ?? 0,
      pageSize: snapshot.pageSize,
      nextPage: snapshot.resume?.page ?? (snapshot.page + snapshot.pagesFetched),
      nextCursor: snapshot.resume || { page: snapshot.page + snapshot.pagesFetched, productOffset: 0 },
      hasMore: (snapshot.resume?.page ?? (snapshot.page + snapshot.pagesFetched)) < Math.ceil(snapshot.catalogTotal / snapshot.pageSize),
      productsSeen: snapshot.productsSeen,
      verifiedOffers: snapshot.offers.length,
      rejected: snapshot.rejected,
      detailsEnriched: snapshot.detailsEnriched || 0,
      detailErrors: snapshot.detailErrors || [],
      rateLimited: snapshot.rateLimited,
      completeCatalog: false,
    },
  };
};
