const metaApiBase = document.querySelector('meta[name="api-base"]')?.content?.trim();
const API_BASE = metaApiBase || (window.location.protocol.startsWith('http') ? window.location.origin : 'http://127.0.0.1:3000');

const defaultHeaders = { 'Content-Type': 'application/json' };

const secureRandomHex = (byteLength = 32) => {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Безопасная генерация токена недоступна в этом браузере. Откройте сайт по HTTPS и повторите попытку.');
  }
  const bytes = new Uint8Array(byteLength);
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const request = async (path, options = {}) => {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    // Keep JSON content type when callers add Authorization or other headers.
    headers: { ...defaultHeaders, ...(options.headers || {}) },
  });
  const bodyText = await response.text();
  let parsed = null;
  try { parsed = JSON.parse(bodyText || '{}'); } catch { parsed = null; }
  if (!response.ok) {
    const message = parsed?.message || response.statusText || 'Unknown error';
    throw new Error(message);
  }
  return parsed;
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
export const submitOrder = async (payload) => {
  const basketKey = (payload.items || []).map(item => `${item.productId || item.slug || item.sku}x${item.quantity}`).sort().join('|');
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem('rezo_market_checkout_pending') || 'null'); } catch {}
  if (!pending || pending.basketKey !== basketKey) {
    const idempotencyNonce = secureRandomHex(16);
    pending = {
      basketKey,
      idempotencyKey: `checkout:${payload.sessionId || 'guest'}:${idempotencyNonce}`,
      accessToken: secureRandomHex(32),
    };
    sessionStorage.setItem('rezo_market_checkout_pending', JSON.stringify(pending));
  }
  const result = await request('/api/shop/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': pending.idempotencyKey },
    body: JSON.stringify({ ...payload, idempotencyKey: pending.idempotencyKey, customerAccessToken: pending.accessToken }),
  });
  localStorage.setItem('rezo_market_account_token', result.customerAccessToken || pending.accessToken);
  sessionStorage.removeItem('rezo_market_checkout_pending');
  return result;
};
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
