import {
  createCartSession,
  fetchCartSession,
  addCartItem as apiAddCartItem,
  updateCartItem as apiUpdateCartItem,
  deleteCartItem as apiDeleteCartItem,
} from './api.js';

export const SESSION_STORAGE_KEY = 'rezo_market_shop_session';
export const LEGACY_SESSION_STORAGE_KEY = 'mir_salnikov_shop_session';

const getBrowserStorage = () => {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
};

const createSessionId = () => {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return `session_${cryptoApi.randomUUID()}`;
  if (cryptoApi?.getRandomValues) {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    return `session_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  }
  throw new Error('Безопасная генерация сессии недоступна. Откройте магазин по HTTPS и повторите попытку.');
};

const assertCartResponse = (response) => {
  if (!response || typeof response !== 'object' || !response.cart || typeof response.cart !== 'object' || !Array.isArray(response.cart.items)) {
    throw new Error('Сервер вернул некорректные данные корзины. Обновите страницу и повторите попытку.');
  }
  return response;
};

export const createCartStore = ({
  api = {
    createCartSession,
    fetchCartSession,
    addCartItem: apiAddCartItem,
    updateCartItem: apiUpdateCartItem,
    deleteCartItem: apiDeleteCartItem,
  },
  storage = getBrowserStorage(),
  createId = createSessionId,
} = {}) => {
  let sessionId = null;
  let currentCart = null;
  let sessionPromise = null;

  const persistSessionId = (id) => {
    sessionId = id;
    try {
      storage?.setItem(SESSION_STORAGE_KEY, id);
      storage?.removeItem(LEGACY_SESSION_STORAGE_KEY);
    } catch {
      // In-memory session remains available for this tab.
    }
  };

  const readStoredSessionId = () => {
    try {
      const current = storage?.getItem(SESSION_STORAGE_KEY);
      if (current) return current;
      const legacy = storage?.getItem(LEGACY_SESSION_STORAGE_KEY);
      if (!legacy) return null;
      persistSessionId(legacy);
      return legacy;
    } catch {
      return null;
    }
  };

  sessionId = readStoredSessionId();

  const ensureSession = async () => {
    if (sessionId && currentCart) return currentCart;
    if (sessionPromise) return sessionPromise;
    sessionPromise = (async () => {
      if (!sessionId) persistSessionId(createId());
      const response = assertCartResponse(await api.createCartSession(sessionId));
      persistSessionId(response.sessionId || sessionId);
      currentCart = response.cart;
      return currentCart;
    })();

    try {
      return await sessionPromise;
    } finally {
      sessionPromise = null;
    }
  };

  const requireSession = () => {
    if (!sessionId) throw new Error('Корзина ещё не инициализирована. Обновите страницу.');
    return sessionId;
  };

  return {
    initCart: async () => {
      if (!sessionId) return ensureSession();
      const response = assertCartResponse(await api.fetchCartSession(sessionId));
      currentCart = response.cart;
      return currentCart;
    },
    getCart: () => currentCart || { items: [], totalAmount: 0, itemCount: 0 },
    getSessionId: () => sessionId,
    addToCart: async (productId, quantity = 1) => {
      await ensureSession();
      const response = assertCartResponse(await api.addCartItem(requireSession(), productId, quantity));
      currentCart = response.cart;
      return currentCart;
    },
    updateItem: async (itemId, quantity) => {
      const response = assertCartResponse(await api.updateCartItem(requireSession(), itemId, quantity));
      currentCart = response.cart;
      return currentCart;
    },
    removeItem: async (itemId) => {
      const response = assertCartResponse(await api.deleteCartItem(requireSession(), itemId));
      currentCart = response.cart;
      return currentCart;
    },
    setCart: (cart) => {
      if (!cart || typeof cart !== 'object' || !Array.isArray(cart.items)) {
        throw new TypeError('Некорректный объект корзины');
      }
      currentCart = cart;
    },
  };
};

const cartStore = createCartStore();

export const initCart = (...args) => cartStore.initCart(...args);
export const getCart = (...args) => cartStore.getCart(...args);
export const getSessionId = (...args) => cartStore.getSessionId(...args);
export const addToCart = (...args) => cartStore.addToCart(...args);
export const updateItem = (...args) => cartStore.updateItem(...args);
export const removeItem = (...args) => cartStore.removeItem(...args);
export const setCart = (...args) => cartStore.setCart(...args);
