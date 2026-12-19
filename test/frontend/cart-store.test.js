import test from 'node:test';
import assert from 'node:assert/strict';
import { createCartStore, SESSION_STORAGE_KEY, LEGACY_SESSION_STORAGE_KEY } from '../../src/cart-store.js';

const memoryStorage = (initial = {}) => {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    snapshot: () => Object.fromEntries(values),
  };
};

const cart = (sessionId, items = []) => ({
  id: 'cart-1',
  sessionId,
  items,
  itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
  totalAmount: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
});

test('creates and persists a new session when storage is empty', async () => {
  const storage = memoryStorage();
  const calls = [];
  const store = createCartStore({
    storage,
    createId: () => 'session-test',
    api: {
      createCartSession: async (id) => { calls.push(id); return { sessionId: id, cart: cart(id) }; },
      fetchCartSession: async () => { throw new Error('unexpected fetch'); },
    },
  });

  const result = await store.initCart();
  assert.equal(result.sessionId, 'session-test');
  assert.equal(store.getSessionId(), 'session-test');
  assert.equal(storage.getItem(SESSION_STORAGE_KEY), 'session-test');
  assert.deepEqual(calls, ['session-test']);
});

test('restores a legacy session and migrates its storage key', async () => {
  const storage = memoryStorage({ [LEGACY_SESSION_STORAGE_KEY]: 'legacy-session' });
  const store = createCartStore({
    storage,
    api: {
      fetchCartSession: async (id) => ({ cart: cart(id) }),
    },
  });

  await store.initCart();
  assert.equal(store.getSessionId(), 'legacy-session');
  assert.equal(storage.getItem(SESSION_STORAGE_KEY), 'legacy-session');
  assert.equal(storage.getItem(LEGACY_SESSION_STORAGE_KEY), null);
});

test('does not create a second session when fetching an existing cart fails', async () => {
  let createCalls = 0;
  const store = createCartStore({
    storage: memoryStorage({ [SESSION_STORAGE_KEY]: 'existing' }),
    api: {
      fetchCartSession: async () => { throw new Error('server unavailable'); },
      createCartSession: async () => { createCalls += 1; return { cart: cart('existing') }; },
    },
  });

  await assert.rejects(store.initCart(), /server unavailable/);
  assert.equal(createCalls, 0);
  assert.equal(store.getSessionId(), 'existing');
});

test('concurrent first-time additions share one session creation', async () => {
  let createCalls = 0;
  let addCalls = 0;
  const store = createCartStore({
    storage: memoryStorage(),
    createId: () => 'parallel-session',
    api: {
      createCartSession: async (id) => {
        createCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return { sessionId: id, cart: cart(id) };
      },
      addCartItem: async (id, productId, quantity) => {
        addCalls += 1;
        return { cart: cart(id, [{ id: productId, quantity, price: 100 }]) };
      },
    },
  });

  await Promise.all([store.addToCart('product-a'), store.addToCart('product-b')]);
  assert.equal(createCalls, 1);
  assert.equal(addCalls, 2);
});

test('add, update and delete always use the stored session id', async () => {
  const used = [];
  const store = createCartStore({
    storage: memoryStorage({ [SESSION_STORAGE_KEY]: 'session-42' }),
    api: {
      fetchCartSession: async (id) => ({ cart: cart(id) }),
      addCartItem: async (id) => { used.push(id); return { cart: cart(id) }; },
      updateCartItem: async (id) => { used.push(id); return { cart: cart(id) }; },
      deleteCartItem: async (id) => { used.push(id); return { cart: cart(id) }; },
    },
  });

  await store.initCart();
  await store.addToCart('product');
  await store.updateItem('item', 2);
  await store.removeItem('item');
  assert.deepEqual(used, ['session-42', 'session-42', 'session-42']);
});

test('rejects malformed API cart responses instead of silently resetting state', async () => {
  const store = createCartStore({
    storage: memoryStorage(),
    createId: () => 'session-malformed',
    api: { createCartSession: async () => ({ success: true }) },
  });

  await assert.rejects(store.initCart(), /некорректные данные корзины/);
});

test('setCart validates its input', () => {
  const store = createCartStore({ storage: memoryStorage() });
  assert.throws(() => store.setCart(null), /Некорректный объект корзины/);
});
