import {
  createCartSession,
  fetchCartSession,
  addCartItem as apiAddCartItem,
  updateCartItem as apiUpdateCartItem,
  deleteCartItem as apiDeleteCartItem,
} from './api.js';

const SESSION_STORAGE_KEY = 'rezo_market_shop_session';
const LEGACY_SESSION_STORAGE_KEY = 'mir_salnikov_shop_session';

const readSessionId = () => {
  try {
    const current = localStorage.getItem(SESSION_STORAGE_KEY);
    if (current) return current;
    const legacy = localStorage.getItem(LEGACY_SESSION_STORAGE_KEY);
    if (!legacy) return null;
    // Preserve an existing server-side cart once; subsequent reads use the REZO key.
    localStorage.setItem(SESSION_STORAGE_KEY, legacy);
    localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    return legacy;
  } catch {
    // Storage can be disabled by browser privacy settings; keep the session in memory.
    return null;
  }
};

let sessionId = readSessionId();
let currentCart = null;

const createSessionId = () => `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const saveSessionId = (id) => {
  sessionId = id;
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, id);
    localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
  } catch {
    // The cart remains usable for this tab even when persistent storage is unavailable.
  }
};

const ensureSession = async () => {
  if (!sessionId) {
    saveSessionId(createSessionId());
  }
  const response = await createCartSession(sessionId);
  saveSessionId(response.sessionId || sessionId);
  currentCart = response.cart;
  return currentCart;
};

export const initCart = async () => {
  // GET /cart/:sessionId already creates an empty cart when the session is new.
  // Do not hide network/5xx failures by retrying with a second session.
  const current = sessionId ? await fetchCartSession(sessionId) : null;
  if (current?.cart) {
    currentCart = current.cart;
    return currentCart;
  }
  return ensureSession();
};

export const getCart = () => currentCart || { items: [], totalAmount: 0, itemCount: 0 };

export const getSessionId = () => sessionId;

export const addToCart = async (productId, quantity = 1) => {
  const current = await ensureSession();
  const response = await apiAddCartItem(current.sessionId, productId, quantity);
  currentCart = response.cart;
  return currentCart;
};

export const updateItem = async (itemId, quantity) => {
  if (!sessionId) throw new Error('Session is missing');
  const response = await apiUpdateCartItem(sessionId, itemId, quantity);
  currentCart = response.cart;
  return currentCart;
};

export const removeItem = async (itemId) => {
  if (!sessionId) throw new Error('Session is missing');
  const response = await apiDeleteCartItem(sessionId, itemId);
  currentCart = response.cart;
  return currentCart;
};

export const setCart = (cart) => {
  currentCart = cart;
};
