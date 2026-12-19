import { createHttpClient, HttpError } from './http-client.js';

const metaApiBase = globalThis.document?.querySelector('meta[name="api-base"]')?.content?.trim();
const browserLocation = globalThis.window?.location || globalThis.location;
const API_BASE = metaApiBase || (browserLocation?.protocol?.startsWith('http') ? browserLocation.origin : 'http://127.0.0.1:3000');
const { request } = createHttpClient({ baseUrl: API_BASE });

const secureRandomHex = (byteLength = 32) => {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Безопасная генерация токена недоступна в этом браузере. Откройте сайт по HTTPS и повторите попытку.');
  }
  const bytes = new Uint8Array(byteLength);
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const queryString = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value == null || value === '') return;
    query.set(key, String(value));
  });
  const value = query.toString();
  return value ? `?${value}` : '';
};

export { HttpError };
export { request };
export const getApiBase = () => API_BASE;
export const fetchCategories = () => request('/api/shop/categories');
export const fetchFilterOptions = () => request('/api/shop/filters');
export const fetchCategory = (slug) => request(`/api/shop/categories/${encodeURIComponent(slug)}`);
export const fetchProducts = (filters = {}) => request(`/api/shop/products${queryString(filters)}`);
export const searchProducts = (filters = {}) => request(`/api/shop/search${queryString(filters)}`);
export const fetchProduct = (slug) => request(`/api/shop/products/${encodeURIComponent(slug)}`);
export const fetchContentPage = (slug) => request(`/api/shop/pages/${encodeURIComponent(slug)}`);
export const fetchStoreSettings = () => request('/api/shop/settings');
export const createCartSession = (sessionId) => request('/api/shop/cart', { method: 'POST', body: JSON.stringify({ sessionId }) });
export const fetchCartSession = (sessionId) => request(`/api/shop/cart/${encodeURIComponent(sessionId)}`);
export const addCartItem = (sessionId, productId, quantity = 1) => request('/api/shop/cart/items', { method: 'POST', body: JSON.stringify({ sessionId, productId, quantity }) });
export const updateCartItem = (sessionId, itemId, quantity) => request(`/api/shop/cart/items/${encodeURIComponent(itemId)}`, { method: 'PATCH', body: JSON.stringify({ sessionId, quantity }) });
export const deleteCartItem = (sessionId, itemId) => request(`/api/shop/cart/items/${encodeURIComponent(itemId)}`, { method: 'DELETE', body: JSON.stringify({ sessionId }) });
export const unsubscribeAccountMarketing = (token) => request('/api/shop/account/marketing/unsubscribe', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
export const saveCartRecoveryContact = (payload, token) => request('/api/shop/cart/recovery-contact', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
const getBrowserStorage = (name) => {
  try { return globalThis[name] || null; } catch { return null; }
};

const createCheckoutFingerprint = async (payload) => {
  const normalized = JSON.stringify({
    sessionId: String(payload?.sessionId || ''),
    items: (Array.isArray(payload?.items) ? payload.items : [])
      .map(item => ({ product: String(item.productId || item.slug || item.sku || ''), quantity: Number(item.quantity) || 0 }))
      .sort((a, b) => a.product.localeCompare(b.product)),
    customerName: String(payload?.customerName || '').trim(),
    phone: String(payload?.phone || '').trim(),
    email: String(payload?.email || '').trim().toLowerCase(),
    city: String(payload?.city || '').trim(),
    address: String(payload?.address || '').trim(),
    contactMethod: String(payload?.contactMethod || '').trim(),
    deliveryMethod: String(payload?.deliveryMethod || '').trim(),
    comment: String(payload?.comment || '').trim(),
    marketingConsent: payload?.marketingConsent === true,
  });
  const bytes = new TextEncoder().encode(normalized);
  if (globalThis.crypto?.subtle?.digest) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  // Non-cryptographic fallback is used only for change detection; no PII is stored.
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return `fnv64-${hash.toString(16)}`;
};

export const createOrderSubmitter = ({
  requestImpl = request,
  sessionStore = getBrowserStorage('sessionStorage'),
  localStore = getBrowserStorage('localStorage'),
  randomHex = secureRandomHex,
  apiBase = API_BASE,
} = {}) => async (payload) => {
  const checkoutFingerprint = await createCheckoutFingerprint(payload);
  let pending = null;

  try { pending = JSON.parse(sessionStore?.getItem('rezo_market_checkout_pending') || 'null'); } catch {}
  if (!pending || pending.checkoutFingerprint !== checkoutFingerprint || !pending.idempotencyKey || !pending.accessToken) {
    pending = {
      checkoutFingerprint,
      idempotencyKey: `checkout:${payload.sessionId || 'guest'}:${randomHex(16)}`,
      accessToken: randomHex(32),
    };
    try {
      if (!sessionStore) throw new Error('Storage unavailable');
      sessionStore.setItem('rezo_market_checkout_pending', JSON.stringify(pending));
    } catch {
      throw new Error('Не удалось сохранить безопасный ключ заказа в этой вкладке. Разрешите хранилище браузера и повторите попытку.');
    }
  }

  const result = await requestImpl('/api/shop/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': pending.idempotencyKey },
    body: JSON.stringify({ ...payload, idempotencyKey: pending.idempotencyKey, customerAccessToken: pending.accessToken }),
  });

  if (!result?.order?.id) {
    throw new HttpError('Сервер не подтвердил номер заказа. Не отправляйте заказ повторно; обратитесь к менеджеру.', {
      status: 502,
      payload: result,
      url: `${apiBase}/api/shop/orders`,
    });
  }

  try {
    localStore?.setItem('rezo_market_account_token', result.customerAccessToken || pending.accessToken);
  } catch {
    // Order creation has already succeeded. Do not turn a successful order into a failed checkout.
  }
  try { sessionStore?.removeItem('rezo_market_checkout_pending'); } catch {}
  return result;
};

export const submitOrder = createOrderSubmitter();
export const requestAccountOtp = (phone) => request('/api/shop/account/request-otp', { method: 'POST', body: JSON.stringify({ phone }) });
export const verifyAccountOtp = (phone, code) => request('/api/shop/account/verify-otp', { method: 'POST', body: JSON.stringify({ phone, code }) });
export const fetchAccountProfile = (token) => request('/api/shop/account/profile', { headers: { Authorization: `Bearer ${token}` } });
export const saveAccountAddress = (payload, token) => request('/api/shop/account/addresses', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
export const deleteAccountAddress = (id, token) => request(`/api/shop/account/addresses/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
export const addAccountFavorite = (productId, token) => request('/api/shop/account/favorites', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ productId }) });
export const removeAccountFavorite = (id, token) => request(`/api/shop/account/favorites/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
export const fetchAccountOrders = (token) => request('/api/shop/account/orders', { headers: { Authorization: `Bearer ${token}` } });
export const fetchOrderTracking = (orderId, token) => request(`/api/shop/orders/${encodeURIComponent(orderId)}/track?token=${encodeURIComponent(token)}`);
export const quoteCheckout = (items) => request('/api/shop/checkout/quote', { method: 'POST', body: JSON.stringify({ items }) });
export const submitSelectionRequest = (payload) => request('/api/shop/selection-request', { method: 'POST', body: JSON.stringify(payload) });
export const sendAnalyticsEvent = (payload) => request('/api/shop/analytics/event', { method: 'POST', body: JSON.stringify(payload) });
export const askShopAssistant = (question) => request('/api/shop/assistant/ask', { method: 'POST', body: JSON.stringify({ question, context: 'shop' }) });
