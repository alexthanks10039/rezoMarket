import express, { Router } from 'express';
import { createLeadRecord } from '../leads.store.js';
import { importSeedCatalogToVendure } from '../modules/integrations/vendure/vendure.import.service.js';
import {
  applyVendureOrderAction,
  createVendureDraftOrderFromShopOrder,
  fetchVendureOrder,
  getVendureCommerceMethods,
  quoteVendureCheckout,
} from '../modules/integrations/vendure/vendure.order.service.js';
import { searchCatalog } from '../modules/search/opensearch.service.js';
import { sendOwnerLeadNotification } from '../telegram.service.js';
import * as shopStore from './store.js';
import * as shopDb from './db.js';
import * as catalogImport from './catalog-import.service.js';
import { requireAdminKey } from '../modules/shared/admin-auth.js';

export const shopRouter = Router();

const formatValidationError = (message) => ({ success: false, message });

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return undefined;
  const normalized = value.toLowerCase();
  return normalized === 'true' ? true : normalized === 'false' ? false : undefined;
};

const parseNumber = (value) => {
  const result = Number(value);
  return Number.isNaN(result) ? undefined : result;
};

shopRouter.get('/api/shop/categories', async (_req, res) => {
  try {
    const categories = await shopDb.listCategories();
    return res.json({ items: categories || shopStore.listCategories() });
  } catch (error) {
    console.error('[shop.categories.db_error]', error);
    return res.status(503).json({ success: false, message: 'Catalog database unavailable' });
  }
});

shopRouter.get('/api/shop/filters', async (_req, res) => {
  try {
    const filters = await shopDb.getCatalogFilters();
    return res.json(filters || shopStore.getCatalogFilters());
  } catch (error) {
    console.error('[shop.filters.db_error]', error);
    return res.status(503).json({ success: false, message: 'Catalog database unavailable' });
  }
});

shopRouter.get('/api/shop/commerce/methods', async (_req, res) => {
  try {
    const methods = await getVendureCommerceMethods();
    res.json({ success: true, ...methods });
  } catch (error) {
    console.error('[shop.commerce.methods_error]', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to load commerce methods' });
  }
});

shopRouter.post('/api/shop/checkout/quote', async (req, res) => {
  try {
    const quote = await shopDb.quoteCheckout(req.body?.items || []) || await quoteVendureCheckout({ items: req.body?.items || [] });
    return res.status(quote.ok ? 200 : 422).json({ success: quote.ok, quote });
  } catch (error) {
    console.error('[shop.checkout.quote_error]', error);
    return res.status(500).json({ success: false, message: error.message || 'Checkout quote failed' });
  }
});

shopRouter.get('/api/shop/categories/:slug', async (req, res) => {
  try {
    const dbCategory = await shopDb.getCategoryBySlug(req.params.slug);
    if (dbCategory) {
      const result = await shopDb.searchCatalog({ category: dbCategory.slug, page: 1, limit: 100 });
      return res.json({ category: dbCategory, products: result?.items || [] });
    }
    const category = shopStore.getCategoryBySlug(req.params.slug);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    const products = (await searchCatalog({ category: category.slug, page: 1, limit: 100 })).items;
    return res.json({ category, products });
  } catch (error) {
    console.error('[shop.category.db_error]', error);
    return res.status(503).json({ success: false, message: 'Catalog database unavailable' });
  }
});

shopRouter.get('/api/shop/products', async (req, res) => {
  const query = req.query || {};
  const filters = {
    q: query.search, category: query.category, brand: query.brand, size: query.size,
    applianceType: query.applianceType, material: query.material, compatibility: query.compatibility,
    minPrice: parseNumber(query.minPrice), maxPrice: parseNumber(query.maxPrice),
    inStock: query.inStock, hasDiscount: parseBoolean(query.hasDiscount), sort: query.sort,
    page: parseNumber(query.page) || 1, limit: parseNumber(query.limit) || 12,
  };
  try {
    const databaseResult = await shopDb.searchCatalog(filters);
    if (databaseResult) return res.json(databaseResult);
    const response = await searchCatalog(filters);
    return res.json(response);
  } catch (error) {
    console.error('[shop.products.db_error]', error);
    return res.status(503).json({ success: false, message: 'Catalog database unavailable' });
  }
});

shopRouter.get('/api/shop/products/:slug', async (req, res) => {
  try {
    const databaseProduct = await shopDb.getProductBySlug(req.params.slug);
    if (databaseProduct) return res.json({ product: databaseProduct });
    const indexed = await searchCatalog({ slug: req.params.slug, page: 1, limit: 1 });
    if (indexed.items?.[0]) return res.json({ product: { ...indexed.items[0], images: indexed.items[0].images || [], analogs: [] } });
    const product = shopStore.getProductBySlug(req.params.slug);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const analogs = shopStore.findProductsBySlugs(product.analogs || []);
    return res.json({ product: { ...product, analogs } });
  } catch (error) {
    console.error('[shop.product.db_error]', error);
    return res.status(503).json({ success: false, message: 'Catalog database unavailable' });
  }
});

shopRouter.post('/api/shop/cart', async (req, res) => {
  const sessionId = String(req.body?.sessionId || '').trim() || `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    const cart = await shopDb.getOrCreateCart(sessionId) || shopStore.getOrCreateCart(sessionId);
    return res.status(201).json({ success: true, cart, sessionId });
  } catch (error) {
    console.error('[shop.cart.create_error]', error);
    return res.status(503).json({ success:false, message:'Cart storage unavailable' });
  }
});

shopRouter.get('/api/shop/cart/:sessionId', async (req, res) => {
  try {
    const cart = await shopDb.getOrCreateCart(req.params.sessionId) || shopStore.getOrCreateCart(req.params.sessionId);
    if (!cart) return res.status(400).json(formatValidationError('Session ID is required'));
    return res.json({ cart });
  } catch (error) {
    console.error('[shop.cart.get_error]', error);
    return res.status(503).json({ success:false, message:'Cart storage unavailable' });
  }
});

shopRouter.post('/api/shop/cart/items', async (req, res) => {
  const { sessionId, productId, quantity } = req.body || {};
  if (!sessionId || !productId) return res.status(400).json(formatValidationError('sessionId and productId are required'));
  try {
    await shopDb.getOrCreateCart(sessionId);
    const databaseCart = await shopDb.addCartItem(sessionId, productId, quantity || 1);
    const cart = shopDb.isDatabaseConfigured()
      ? databaseCart
      : (databaseCart || shopStore.addCartItem(sessionId, productId, quantity || 1));
    if (!cart) return res.status(404).json(formatValidationError('Product not found, unpublished, demo-only or unavailable for cart'));
    return res.status(201).json({ success:true, cart });
  } catch (error) {
    console.error('[shop.cart.add_error]', error);
    return res.status(503).json({ success:false, message:'Cart storage unavailable' });
  }
});

shopRouter.patch('/api/shop/cart/items/:id', async (req, res) => {
  const { sessionId, quantity } = req.body || {};
  if (!sessionId || quantity == null) return res.status(400).json(formatValidationError('sessionId and quantity are required'));
  try {
    const cart = await shopDb.updateCartItem(sessionId, req.params.id, quantity) || shopStore.updateCartItem(sessionId, req.params.id, quantity);
    if (!cart) return res.status(404).json(formatValidationError('Cart item not found or invalid quantity'));
    return res.json({ success:true, cart });
  } catch (error) {
    console.error('[shop.cart.update_error]', error);
    return res.status(503).json({ success:false, message:'Cart storage unavailable' });
  }
});

shopRouter.delete('/api/shop/cart/items/:id', async (req, res) => {
  const sessionId = String(req.query.sessionId || req.body?.sessionId || '').trim();
  if (!sessionId) return res.status(400).json(formatValidationError('sessionId is required'));
  try {
    const cart = await shopDb.removeCartItem(sessionId, req.params.id) || shopStore.removeCartItem(sessionId, req.params.id);
    if (!cart) return res.status(404).json(formatValidationError('Cart item not found'));
    return res.json({ success:true, cart });
  } catch (error) {
    console.error('[shop.cart.remove_error]', error);
    return res.status(503).json({ success:false, message:'Cart storage unavailable' });
  }
});

shopRouter.post('/api/shop/orders', async (req, res) => {
  const body = req.body || {};
  const requiredFields = ['customerName', 'phone', 'items'];
  for (const field of requiredFields) {
    if (!body[field]) {
      return res.status(400).json(formatValidationError(`${field} is required`));
    }
  }

  let checkoutQuote = null;
  try {
    checkoutQuote = await shopDb.quoteCheckout(body.items) || await quoteVendureCheckout({ items: body.items });
  } catch (error) {
    console.error('[shop.order.quote_error]', error);
    return res.status(500).json(formatValidationError(error.message || 'Checkout quote failed'));
  }
  if (!checkoutQuote.ok) {
    return res.status(409).json({
      success: false,
      message: 'Some cart items are unavailable or changed',
      quote: checkoutQuote,
    });
  }

  const quotedItems = checkoutQuote.lines.map((line) => ({
    productId: line.productSlug || line.productId,
    slug: line.productSlug,
    title: line.title,
    sku: line.sku,
    price: line.unitPrice,
    quantity: line.quantity,
  }));

  const order = shopStore.createOrder({
    sessionId: body.sessionId,
    customerName: body.customerName,
    phone: body.phone,
    city: body.city,
    contactMethod: body.contactMethod,
    deliveryMethod: body.deliveryMethod,
    comment: body.comment,
    items: quotedItems,
    totalAmount: checkoutQuote.totalWithTax,
    source: body.source || 'shop',
  });

  try {
    await shopDb.saveOrder(order);
  } catch (error) {
    console.error('[shop.order.persistence_error]', error);
    return res.status(503).json({ success:false, message:'Order storage unavailable' });
  }

  const leadPayload = {
    name: order.customerName,
    phone: order.phone,
    service: 'Магазин Мир Сальников',
    objectType: order.deliveryMethod,
    address: order.city || '',
    comment: `Заказ ${order.id}. Товары: ${order.items.map((item) => `${item.title} x${item.quantity}`).join(', ')}. ${order.comment || ''}`,
    calculatorData: {
      items: order.items,
      total: order.totalAmount,
    },
    calculatedPrice: order.totalAmount,
    source: 'shop_order',
    sourcePage: body.sourcePage || '/cart',
    meta: { orderId: order.id, cartItems: order.items.length },
  };

  const lead = createLeadRecord(leadPayload);
  let telegramResult = 'skipped';
  let vendureResult = { ok: false, skipped: true, reason: 'not_attempted' };

  try {
    await sendOwnerLeadNotification(lead);
    telegramResult = 'sent';
  } catch (error) {
    console.error('[shop.order.telegram_error]', error);
    telegramResult = 'failed';
  }

  try {
    vendureResult = await createVendureDraftOrderFromShopOrder(order);
    if (vendureResult.ok && vendureResult.order) {
      shopStore.attachVendureOrder(order.id, vendureResult.order);
    }
  } catch (error) {
    console.error('[shop.order.vendure_draft_error]', error);
    vendureResult = { ok: false, error: error.message };
  }

  if (body.sessionId) {
    await shopDb.clearCart(body.sessionId);
    shopStore.clearCart(body.sessionId);
  }

  return res.status(201).json({
    success: true,
    order: shopStore.getOrderById(order.id) || order,
    quote: checkoutQuote,
    leadId: lead.id,
    telegram: telegramResult,
    vendure: vendureResult,
  });
});

shopRouter.post('/api/shop/selection-request', async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.phone || !(body.message || body.applianceModel || body.partSize)) {
    return res.status(400).json(formatValidationError('name, phone and at least one selection field are required')); 
  }

  const selection = shopStore.createSelectionRequest({
    name: body.name,
    phone: body.phone,
    message: body.message,
    applianceModel: body.applianceModel,
    partSize: body.partSize,
    comment: body.comment,
    source: 'shop_selection',
  });

  try {
    await shopDb.saveSelectionRequest(selection);
  } catch (error) {
    console.error('[shop.selection.persistence_error]', error);
    return res.status(503).json({ success:false, message:'Selection request storage unavailable' });
  }

  const leadPayload = {
    name: selection.name,
    phone: selection.phone,
    service: 'Подбор детали',
    objectType: selection.applianceModel || 'подбор детали',
    address: '',
    comment: `Запрос подбора: ${selection.message || ''} ${selection.partSize ? `Размер: ${selection.partSize}` : ''} ${selection.comment || ''}`,
    source: 'selection_request',
    sourcePage: '/selection',
    meta: {
      applianceModel: selection.applianceModel,
      partSize: selection.partSize,
    },
  };

  const lead = createLeadRecord(leadPayload);
  let telegramResult = 'skipped';
  try {
    await sendOwnerLeadNotification(lead);
    telegramResult = 'sent';
  } catch (error) {
    console.error('[shop.selection.telegram_error]', error);
    telegramResult = 'failed';
  }

  return res.status(201).json({ success: true, selection, leadId: lead.id, telegram: telegramResult });
});

shopRouter.post('/api/shop/analytics', async (req, res) => {
  const body = req.body || {};
  if (!body.eventType) return res.status(400).json(formatValidationError('eventType is required'));
  try {
    const event = shopStore.logAnalyticsEvent(body);
    await shopDb.saveAnalyticsEvent(event);
    console.info('[shop.analytics]', event);
    return res.status(201).json({ success:true, event });
  } catch (error) {
    console.error('[shop.analytics.persistence_error]', error);
    return res.status(503).json({ success:false, message:'Analytics storage unavailable' });
  }
});

shopRouter.get('/api/admin/shop/products', requireAdminKey, async (req, res) => {
  try {
    const items = await shopDb.listAdminProducts({ limit: req.query.limit, includeDrafts: req.query.includeDrafts !== 'false' });
    return res.json({ success: true, items: items || shopStore.listProducts({ page: 1, limit: 200 }).items, provider: items ? 'neon' : 'memory' });
  } catch (error) {
    console.error('[shop.admin.products_error]', error);
    return res.status(503).json({ success: false, message: error.message || 'Products unavailable' });
  }
});

shopRouter.post('/api/admin/shop/products', requireAdminKey, async (req, res) => {
  try {
    const product = await shopDb.saveAdminProduct(req.body || {}) || shopStore.createProduct(req.body || {});
    return res.status(201).json({ success: true, product });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || 'Product creation failed' });
  }
});

shopRouter.patch('/api/admin/shop/products/:id', requireAdminKey, async (req, res) => {
  try {
    const product = await shopDb.saveAdminProduct(req.body || {}, req.params.id) || shopStore.updateProduct(req.params.id, req.body || {});
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    return res.json({ success: true, product });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || 'Product update failed' });
  }
});

shopRouter.delete('/api/admin/shop/products/:id', requireAdminKey, async (req, res) => {
  try {
    const removed = await shopDb.removeAdminProduct(req.params.id) || shopStore.deleteProduct(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Product not found' });
    return res.json({ success: true, archived: Boolean(removed.id) });
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message || 'Product archive failed' });
  }
});

shopRouter.get('/api/admin/shop/categories', requireAdminKey, async (_req, res) => {
  try {
    const items = await shopDb.listAdminCategories();
    return res.json({ success: true, items: items || shopStore.listCategories(), provider: items ? 'neon' : 'memory' });
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message || 'Categories unavailable' });
  }
});

shopRouter.post('/api/admin/shop/categories', requireAdminKey, async (req, res) => {
  try {
    const category = await shopDb.saveAdminCategory(req.body || {}) || shopStore.createCategory(req.body || {});
    return res.status(201).json({ success: true, category });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || 'Category creation failed' });
  }
});

shopRouter.patch('/api/admin/shop/categories/:id', requireAdminKey, async (req, res) => {
  try {
    const category = await shopDb.saveAdminCategory(req.body || {}, req.params.id) || shopStore.updateCategory(req.params.id, req.body || {});
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    return res.json({ success: true, category });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || 'Category update failed' });
  }
});

shopRouter.delete('/api/admin/shop/categories/:id', requireAdminKey, async (req, res) => {
  try {
    const removed = await shopDb.removeAdminCategory(req.params.id) || shopStore.deleteCategory(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Category not found' });
    return res.json({ success: true, archived: Boolean(removed.id) });
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message || 'Category archive failed' });
  }
});

shopRouter.get('/api/admin/shop/channels', requireAdminKey, async (_req, res) => {
  try {
    const result = await shopDb.pool?.query('SELECT code,title,is_active,settings FROM sales_channels ORDER BY title');
    return res.json({ success: true, items: result?.rows || [
      { code: 'website', title: 'Сайт', is_active: true },
      { code: 'kaspi', title: 'Kaspi', is_active: true },
      { code: 'halyk', title: 'Halyk Market', is_active: true },
      { code: 'forte', title: 'ForteMarket', is_active: true },
    ] });
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message || 'Channels unavailable' });
  }
});

shopRouter.get('/api/admin/shop/history', requireAdminKey, async (req, res) => {
  try {
    const items = await shopDb.listAdminChangeHistory({
      entityType: req.query.entityType || req.query.entity_type || null,
      entityId: req.query.entityId || null,
      limit: req.query.limit,
    });
    return res.json({ success: true, items: items || [] });
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message || 'Change history unavailable' });
  }
});

shopRouter.get('/api/admin/shop/selection-requests', requireAdminKey, async (req, res) => {
  try {
    const items = await shopDb.listAdminSelectionRequests({ limit: req.query.limit });
    return res.json({ success: true, items: items || shopStore.listSelectionRequests() });
  } catch (error) {
    console.error('[shop.admin.selection_requests_error]', error);
    return res.status(503).json({ success: false, message: 'Selection requests unavailable' });
  }
});

shopRouter.patch('/api/admin/shop/selection-requests/:id', requireAdminKey, async (req, res) => {
  const status = String(req.body?.status || '').trim();
  const allowed = ['new', 'in_progress', 'completed', 'cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ success: false, message: 'Invalid selection request status' });
  try {
    const saved = await shopDb.updateAdminSelectionRequestStatus(req.params.id, status);
    if (saved) return res.json({ success: true, item: saved });
    if (shopDb.isDatabaseConfigured()) return res.status(404).json({ success: false, message: 'Selection request not found' });
    const item = shopStore.updateSelectionRequestStatus(req.params.id, status);
    if (!item) return res.status(404).json({ success: false, message: 'Selection request not found' });
    return res.json({ success: true, item });
  } catch (error) {
    console.error('[shop.admin.selection_request_status_error]', error);
    return res.status(503).json({ success: false, message: 'Selection request status unavailable' });
  }
});

shopRouter.get('/api/admin/shop/orders', requireAdminKey, async (req, res) => {
  try {
    const items = await shopDb.listAdminOrders({ status: req.query.status || null, limit: req.query.limit });
    return res.json({ success: true, items: items || shopStore.listOrders() });
  } catch (error) {
    console.error('[shop.admin.orders_error]', error);
    return res.status(503).json({ success: false, message: 'Orders unavailable' });
  }
});

shopRouter.patch('/api/admin/shop/orders/:id/status', requireAdminKey, async (req, res) => {
  const status = String(req.body?.status || '').trim();
  const allowed = ['new', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled', 'refunded'];
  if (!allowed.includes(status)) return res.status(400).json({ success: false, message: 'Invalid order status' });
  try {
    const saved = await shopDb.updateAdminOrderStatus(req.params.id, status);
    if (saved) return res.json({ success: true, order: saved });
    if (shopDb.isDatabaseConfigured()) return res.status(404).json({ success: false, message: 'Order not found' });
    const order = shopStore.updateOrderStatus(req.params.id, status, req.body?.meta);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    return res.json({ success: true, order });
  } catch (error) {
    console.error('[shop.admin.order_status_error]', error);
    return res.status(503).json({ success: false, message: 'Order status unavailable' });
  }
});

const mapAdminCommerceOrder = (row) => {
  if (!row) return null;
  const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  return {
    id: row.id,
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email,
    city: row.city,
    address: row.address,
    contactMethod: row.contact_method,
    deliveryMethod: row.delivery_method,
    comment: row.comment,
    status: row.status,
    currency: row.currency,
    totalAmount: Number(row.total_amount),
    source: row.source,
    vendureOrderId: metadata.vendureOrderId || null,
    vendureOrderCode: metadata.vendureOrderCode || null,
    vendureOrderState: metadata.vendureOrderState || null,
    vendureCurrencyCode: metadata.vendureCurrencyCode || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: row.items || [],
  };
};

shopRouter.get('/api/admin/shop/orders/:id/commerce', requireAdminKey, async (req, res) => {
  try {
    const persistedOrder = await shopDb.getAdminOrderById(req.params.id);
    const localOrder = persistedOrder
      ? mapAdminCommerceOrder(persistedOrder)
      : shopDb.isDatabaseConfigured() ? null : shopStore.getOrderById(req.params.id);
    if (!localOrder) return res.status(404).json({ success: false, message: 'Order not found' });

    if (!localOrder.vendureOrderId && !localOrder.vendureOrderCode) {
      return res.json({ success: true, localOrder, vendure: { ok: false, reason: 'not_linked' } });
    }

    const vendure = await fetchVendureOrder({
      id: localOrder.vendureOrderId,
      code: localOrder.vendureOrderCode,
    });
    if (vendure.ok && vendure.order) {
      const metadata = {
        vendureOrderId: vendure.order.id || localOrder.vendureOrderId,
        vendureOrderCode: vendure.order.code || localOrder.vendureOrderCode,
        vendureOrderState: vendure.order.state || localOrder.vendureOrderState,
        vendureCurrencyCode: vendure.order.currencyCode || localOrder.vendureCurrencyCode || null,
      };
      const updated = await shopDb.updateAdminOrderCommerceMetadata(req.params.id, metadata);
      if (updated) return res.json({ success: true, localOrder: mapAdminCommerceOrder(updated), vendure });
      if (!shopDb.isDatabaseConfigured()) shopStore.attachVendureOrder(localOrder.id, vendure.order);
    }
    return res.json({
      success: true,
      localOrder: shopDb.isDatabaseConfigured() ? localOrder : shopStore.getOrderById(req.params.id),
      vendure,
    });
  } catch (error) {
    console.error('[shop.order.commerce_error]', error);
    return res.status(500).json({ success: false, message: error.message || 'Commerce order fetch failed' });
  }
});

shopRouter.post('/api/admin/shop/orders/:id/commerce/actions', requireAdminKey, async (req, res) => {
  try {
    const persistedOrder = await shopDb.getAdminOrderById(req.params.id);
    const localOrder = persistedOrder
      ? mapAdminCommerceOrder(persistedOrder)
      : shopDb.isDatabaseConfigured() ? null : shopStore.getOrderById(req.params.id);
    if (!localOrder) return res.status(404).json({ success: false, message: 'Order not found' });

    const vendureOrderId = req.body?.vendureOrderId || localOrder.vendureOrderId;
    if (!vendureOrderId) {
      return res.status(409).json({ success: false, message: 'Order is not linked to Vendure' });
    }

    const result = await applyVendureOrderAction({
      orderId: vendureOrderId,
      action: req.body?.action,
      note: req.body?.note,
      state: req.body?.state,
      paymentMethod: req.body?.paymentMethod,
      transactionId: req.body?.transactionId,
      fulfillmentMethod: req.body?.fulfillmentMethod,
      trackingCode: req.body?.trackingCode,
    });

    let updatedLocalOrder = localOrder;
    if (result.ok && result.order) {
      const metadata = {
        vendureOrderId: result.order.id || vendureOrderId,
        vendureOrderCode: result.order.code || localOrder.vendureOrderCode || null,
        vendureOrderState: result.order.state || localOrder.vendureOrderState || null,
        vendureCurrencyCode: result.order.currencyCode || localOrder.vendureCurrencyCode || null,
        vendureAction: req.body?.action || null,
        vendureTrackingCode: req.body?.trackingCode || null,
      };
      const updated = await shopDb.updateAdminOrderCommerceMetadata(
        localOrder.id,
        metadata,
        req.body?.localStatus || null
      );
      if (updated) updatedLocalOrder = mapAdminCommerceOrder(updated);
      else if (!shopDb.isDatabaseConfigured()) {
        shopStore.attachVendureOrder(localOrder.id, result.order);
        if (req.body?.localStatus) {
          shopStore.updateOrderStatus(localOrder.id, req.body.localStatus, { vendureAction: req.body.action });
        }
        updatedLocalOrder = shopStore.getOrderById(localOrder.id);
      }
    }
    return res.status(result.ok ? 200 : 422).json({
      success: result.ok,
      result,
      localOrder: updatedLocalOrder,
    });
  } catch (error) {
    console.error('[shop.order.commerce_action_error]', error);
    return res.status(500).json({ success: false, message: error.message || 'Commerce action failed' });
  }
});

shopRouter.get('/api/admin/shop/analytics', requireAdminKey, async (_req, res) => {
  try {
    const analytics = await shopDb.listAdminAnalytics();
    if (analytics) return res.json({ success: true, ...analytics });
    const items = shopStore.listAnalytics();
    return res.json({ success: true, items, totals: { events: items.length }, events: [] });
  } catch (error) {
    console.error('[shop.admin.analytics_error]', error);
    return res.status(503).json({ success: false, message: 'Analytics unavailable' });
  }
});


shopRouter.get('/api/admin/shop/imports', requireAdminKey, async (req, res) => {
  try {
    const items = await catalogImport.listCatalogImportBatches({ limit: req.query.limit });
    res.json({ success: true, items });
  } catch (error) {
    res.status(503).json({ success: false, message: error.message || 'Import history unavailable' });
  }
});

shopRouter.get('/api/admin/shop/imports/category-mappings', requireAdminKey, async (_req, res) => {
  try {
    const items = await catalogImport.listCatalogCategoryMappings();
    res.json({ success: true, items });
  } catch (error) {
    res.status(503).json({ success: false, message: error.message || 'Category mappings unavailable' });
  }
});

shopRouter.put('/api/admin/shop/imports/category-mappings', requireAdminKey, async (req, res) => {
  try {
    const mapping = await catalogImport.saveCatalogCategoryMapping({
      sourcePlatform: req.body?.sourcePlatform || 'kaspi',
      sourceCategory: req.body?.sourceCategory,
      categorySlug: req.body?.categorySlug,
    });
    res.status(200).json({ success: true, mapping });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message || 'Category mapping failed' });
  }
});


shopRouter.post('/api/admin/shop/imports/xml-preview', requireAdminKey,
  express.text({ type: ['application/xml', 'text/xml'], limit: '5mb' }),
  async (req, res) => {
    try {
      const parsed = catalogImport.parseKaspiXmlFeed(req.body);
      const batch = await catalogImport.createKaspiXmlImportPreview({
        parsed,
        sourceUrl: `kaspi-feed://${parsed.merchantId}/${parsed.feedDate || 'undated'}`,
        operator: 'admin',
      });
      return res.status(201).json({
        success: true,
        feed: { merchantId: parsed.merchantId, feedDate: parsed.feedDate, offers: parsed.rows.length },
        batch,
      });
    } catch (error) {
      const status = /XML|feed|maximum|non-empty|must be/i.test(error.message) ? 400 : 503;
      return res.status(status).json({ success: false, message: error.message || 'Kaspi XML preview failed' });
    }
  },
);

shopRouter.post('/api/admin/shop/imports/preview', requireAdminKey, async (req, res) => {
  try {
    const batch = await catalogImport.createCatalogImportPreview({
      sourcePlatform: req.body?.sourcePlatform || 'kaspi',
      sourceUrl: req.body?.sourceUrl || null,
      rows: req.body?.rows || [],
      categoryMappings: req.body?.categoryMappings || {},
      operator: 'admin',
    });
    res.status(201).json({ success: true, batch });
  } catch (error) {
    const status = /maximum|non-empty|must be|only Kaspi/i.test(error.message) ? 400 : 503;
    res.status(status).json({ success: false, message: error.message || 'Import preview failed' });
  }
});

shopRouter.get('/api/admin/shop/imports/:id', requireAdminKey, async (req, res) => {
  try {
    const batch = await catalogImport.getCatalogImportBatch(req.params.id);
    if (!batch) return res.status(404).json({ success: false, message: 'Import batch not found' });
    res.json({ success: true, batch });
  } catch (error) {
    res.status(503).json({ success: false, message: error.message || 'Import batch unavailable' });
  }
});

shopRouter.post('/api/admin/shop/imports/:id/approve', requireAdminKey, async (req, res) => {
  if (req.body?.confirm !== true) {
    return res.status(400).json({ success: false, message: 'Explicit confirm=true is required to publish imported products' });
  }
  try {
    const batch = await catalogImport.approveCatalogImportBatch(req.params.id, { operator: 'admin' });
    res.json({ success: true, batch });
  } catch (error) {
    const status = /not found|Only a preview/i.test(error.message) ? 409 : 503;
    res.status(status).json({ success: false, message: error.message || 'Import approval failed' });
  }
});

shopRouter.post('/api/admin/shop/import', requireAdminKey, async (_req, res) => {
  try {
    const result = await importSeedCatalogToVendure();
    res.status(202).json({ success: true, ...result });
  } catch (error) {
    console.error('[shop.import.error]', error);
    res.status(500).json({ success: false, message: error.message || 'Shop import failed' });
  }
});
