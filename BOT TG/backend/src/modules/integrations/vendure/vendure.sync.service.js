import * as shopStore from '../../../shop/store.js';
import { pool } from '../../../shop/db.js';
import { createAnalyticsEvent } from '../../shop-analytics/shop-analytics.service.js';
import { rebuildCatalogIndex, toCatalogDocument } from '../../search/opensearch.service.js';
import { fetchVendureOrders, fetchVendureProducts, isVendureAdminConfigured } from './vendure.client.js';

const syncLogs = [];
const productKnowledgeSnapshots = new Map();

export const logVendureSync = ({
  eventType,
  entityType,
  vendureEntityId,
  status = 'success',
  payload = null,
  errorMessage = null,
}) => {
  const record = {
    id: `vendure_sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    eventType,
    entityType,
    vendureEntityId: vendureEntityId ? String(vendureEntityId) : null,
    status,
    payload,
    errorMessage,
    createdAt: new Date().toISOString(),
  };
  syncLogs.unshift(record);
  syncLogs.splice(500);
  return { ...record };
};

export const listVendureSyncLogs = () => syncLogs.slice();

export const upsertProductKnowledgeSnapshot = (product) => {
  const document = toCatalogDocument(product);
  const snapshot = {
    id: `snapshot_${document.variantId || document.productId || document.slug}`,
    vendureProductId: document.productId,
    vendureVariantId: document.variantId,
    sku: document.sku,
    slug: document.slug,
    title: document.title,
    description: document.description,
    specs: {
      size: document.size,
      brand: document.brand,
      material: document.material,
      applianceType: document.applianceType,
      innerDiameter: document.innerDiameter,
      outerDiameter: document.outerDiameter,
      width: document.width,
    },
    compatibility: document.compatibility,
    contentForEmbedding: [
      document.title,
      document.description,
      document.sku,
      document.size,
      document.brand,
      document.material,
      document.applianceType,
      Array.isArray(document.compatibility) ? document.compatibility.join(', ') : document.compatibility,
      document.searchKeywords,
    ].filter(Boolean).join('\n'),
    lastSyncedAt: new Date().toISOString(),
    isActive: true,
  };
  productKnowledgeSnapshots.set(snapshot.id, snapshot);
  return { ...snapshot };
};

export const listProductKnowledgeSnapshots = () => Array.from(productKnowledgeSnapshots.values());

const getFallbackProducts = () => shopStore.listProducts({ page: 1, limit: 1000 }).items;

const asList = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value !== 'string') return [];
  return value.split(',').map((item) => item.trim()).filter(Boolean);
};

const syncVendureProductsToDatabase = async (products) => {
  if (!pool) return { persisted: 0, skipped: products.length, reason: 'database_not_configured' };
  let persisted = 0;
  let skipped = 0;

  for (const product of products) {
    const variant = product.variants?.find((item) => item.enabled !== false);
    if (!product.slug || !variant?.sku) {
      skipped += 1;
      continue;
    }

    const custom = { ...(product.customFields || {}), ...(variant.customFields || {}) };
    const category = product.collections?.[0] || null;
    let categoryId = null;
    if (category?.slug) {
      const categoryResult = await pool.query(
        `INSERT INTO shop_categories(id,title,slug,description,sort_order,is_active,source)
         VALUES($1,$2,$3,$4,0,true,'vendure')
         ON CONFLICT(slug) DO UPDATE SET title=EXCLUDED.title,description=COALESCE(EXCLUDED.description,shop_categories.description),is_active=true,source='vendure',updated_at=now()
         RETURNING id`,
        [`vendure_category_${category.slug}`, category.name || category.slug, category.slug, null]
      );
      categoryId = categoryResult.rows[0]?.id || null;
    }

    const compatibility = asList(custom.compatibility);
    const analogs = asList(custom.analogs);
    const keywords = asList(custom.searchKeywords);
    const productResult = await pool.query(
      `INSERT INTO shop_products(
         id,category_id,title,slug,sku,description,brand,size,material,appliance_type,
         specs,compatibility,analogs,tags,images,is_active,is_demo,source,publication_status
       ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,'[]'::jsonb,$15,false,'vendure','published')
       ON CONFLICT(slug) DO UPDATE SET
         category_id=EXCLUDED.category_id,title=EXCLUDED.title,sku=EXCLUDED.sku,
         description=EXCLUDED.description,brand=EXCLUDED.brand,size=EXCLUDED.size,
         material=EXCLUDED.material,appliance_type=EXCLUDED.appliance_type,
         specs=EXCLUDED.specs,compatibility=EXCLUDED.compatibility,analogs=EXCLUDED.analogs,
         tags=EXCLUDED.tags,is_active=EXCLUDED.is_active,is_demo=false,source='vendure',
         publication_status='published',updated_at=now()
       RETURNING id`,
      [
        `vendure_${product.id}`, categoryId, product.name, product.slug, variant.sku,
        product.description || null, custom.brand || null, custom.size || null,
        custom.material || null, custom.applianceType || null,
        JSON.stringify({
          innerDiameter: custom.innerDiameter ?? null,
          outerDiameter: custom.outerDiameter ?? null,
          width: custom.width ?? null,
        }),
        JSON.stringify(compatibility), JSON.stringify(analogs), JSON.stringify(keywords),
        product.enabled !== false,
      ]
    );
    const localProductId = productResult.rows[0]?.id;
    if (!localProductId) {
      skipped += 1;
      continue;
    }

    const priceMajor = Number(variant.price || 0) / 100;
    await pool.query(
      `INSERT INTO product_channel_listings(
         product_id,channel_id,external_product_id,external_sku,title,description,price,currency,
         stock_quantity,sync_status,last_synced_at
       ) VALUES($1,'website',$2,$3,$4,$5,$6,$7,$8,'synced',now())
       ON CONFLICT(product_id,channel_id) DO UPDATE SET
         external_product_id=EXCLUDED.external_product_id,external_sku=EXCLUDED.external_sku,
         title=EXCLUDED.title,description=EXCLUDED.description,price=EXCLUDED.price,
         currency=EXCLUDED.currency,stock_quantity=EXCLUDED.stock_quantity,
         sync_status='synced',last_synced_at=now(),updated_at=now()`,
      [
        localProductId, String(product.id), variant.sku, product.name, product.description || null,
        priceMajor, variant.currencyCode || 'KZT', Number(variant.stockOnHand || 0),
      ]
    );
    persisted += 1;
  }

  return { persisted, skipped };
};

export const syncVendureProductToDatabase = async (product) => {
  if (!pool) return { persisted: 0, skipped: 1, reason: 'database_not_configured' };
  return syncVendureProductsToDatabase([product]);
};

export const deactivateVendureProductInDatabase = async (vendureProductId) => {
  if (!pool || !vendureProductId) return { deactivated: 0 };
  const result = await pool.query(
    "UPDATE shop_products SET is_active=false,updated_at=now() WHERE id=$1 AND source='vendure'",
    [`vendure_${vendureProductId}`],
  );
  return { deactivated: result.rowCount };
};

const getSyncedOrderStatus = (order) => {
  const vendureState = String(order.state || '').trim();
  const managerStatus = String(order.customFields?.managerStatus || '').trim();
  if (vendureState && !['Draft', 'AddingItems'].includes(vendureState)) {
    return vendureState;
  }
  return managerStatus || vendureState || 'new';
};

export const syncProductsFromVendure = async () => {
  const products = [];
  const hasVendureAdmin = isVendureAdminConfigured();
  if (hasVendureAdmin) {
    let skip = 0;
    const take = 100;
    let total = 0;
    do {
      const response = await fetchVendureProducts({ take, skip });
      total = response.totalItems;
      products.push(...response.items);
      skip += take;
    } while (skip < total);
  } else {
    products.push(...getFallbackProducts());
  }

  const activeProducts = products.filter((product) => product.enabled !== false);
  for (const product of activeProducts) {
    upsertProductKnowledgeSnapshot(product);
  }
  const databaseResult = hasVendureAdmin
    ? await syncVendureProductsToDatabase(activeProducts)
    : { persisted: 0, skipped: activeProducts.length, reason: 'fallback_catalog' };
  const indexResult = await rebuildCatalogIndex(activeProducts);

  logVendureSync({
    eventType: 'manual.product.sync',
    entityType: 'product',
    status: 'success',
    payload: {
      source: hasVendureAdmin ? 'vendure' : 'fallback',
      total: products.length,
      indexed: indexResult.indexed,
      persisted: databaseResult.persisted,
      skippedDatabase: databaseResult.skipped,
    },
  });

  return {
    source: hasVendureAdmin ? 'vendure' : 'fallback',
    total: products.length,
    indexed: indexResult.indexed,
    persisted: databaseResult.persisted,
    skippedDatabase: databaseResult.skipped,
    skipped: indexResult.skipped,
  };
};

export const syncOrdersFromVendure = async () => {
  if (!isVendureAdminConfigured()) {
    const fallbackOrders = shopStore.listOrders();
    return {
      source: 'fallback',
      total: fallbackOrders.length,
      warning: 'Vendure Admin API is not configured; returned local shop orders.',
    };
  }

  const response = await fetchVendureOrders({ take: 50, skip: 0 });
  for (const order of response.items) {
    if (order.customFields?.localOrderId) {
      shopStore.attachVendureOrder(order.customFields.localOrderId, order);
      shopStore.updateOrderStatus(order.customFields.localOrderId, getSyncedOrderStatus(order), {
        vendureSyncAt: new Date().toISOString(),
      });
    }
    createAnalyticsEvent({
      eventType: 'vendure_order_created',
      vendureOrderId: order.id,
      value: order.totalWithTax,
      source: 'vendure_sync',
      meta: { code: order.code, state: order.state, currency: order.currencyCode },
    });
  }
  logVendureSync({
    eventType: 'manual.order.sync',
    entityType: 'order',
    status: 'success',
    payload: { total: response.items.length },
  });
  return { source: 'vendure', total: response.items.length };
};

export const rebuildShopRag = async () => {
  const syncResult = await syncProductsFromVendure();
  logVendureSync({
    eventType: 'rag_rebuild_completed',
    entityType: 'product_knowledge_snapshot',
    status: 'success',
    payload: { snapshots: productKnowledgeSnapshots.size },
  });
  return {
    ...syncResult,
    snapshots: productKnowledgeSnapshots.size,
  };
};

export const rebuildSearchFromFallback = async () => rebuildCatalogIndex(getFallbackProducts());
