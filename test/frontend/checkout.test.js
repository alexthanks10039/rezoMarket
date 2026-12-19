import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderSubmitter, HttpError } from '../../src/api.js';

const createStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    has: (key) => values.has(key),
  };
};

const payload = {
  sessionId: 'cart-session',
  items: [{ productId: 'product-1', quantity: 2 }],
  customerName: 'Test Customer',
  phone: '+77000000000',
};

test('checkout keeps the same idempotency key after a network failure', async () => {
  const sessionStore = createStorage();
  const calls = [];
  let attempt = 0;
  const submit = createOrderSubmitter({
    sessionStore,
    localStore: createStorage(),
    randomHex: (size) => `random-${size}`,
    requestImpl: async (path, options) => {
      calls.push({ path, options, body: JSON.parse(options.body) });
      attempt += 1;
      if (attempt === 1) throw new Error('network failure');
      return { order: { id: 'order-1' }, customerAccessToken: 'access-token' };
    },
  });

  await assert.rejects(submit(payload), /network failure/);
  const pendingRaw = sessionStore.getItem('rezo_market_checkout_pending');
  const pending = JSON.parse(pendingRaw);
  assert.doesNotMatch(pendingRaw, /Тестовый покупатель|\\+77000000000|Test Customer/);
  const result = await submit(payload);

  assert.equal(result.order.id, 'order-1');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers['Idempotency-Key'], pending.idempotencyKey);
  assert.equal(calls[1].options.headers['Idempotency-Key'], pending.idempotencyKey);
  assert.equal(calls[1].body.customerAccessToken, pending.accessToken);
  assert.equal(sessionStore.has('rezo_market_checkout_pending'), false);
});

test('checkout stores account access token when local storage is available', async () => {
  const localStore = createStorage();
  const submit = createOrderSubmitter({
    sessionStore: createStorage(),
    localStore,
    randomHex: () => 'secure-random',
    requestImpl: async () => ({ order: { id: 'order-2' }, customerAccessToken: 'returned-token' }),
  });

  await submit(payload);
  assert.equal(localStore.getItem('rezo_market_account_token'), 'returned-token');
});

test('checkout result validation preserves pending idempotency key', async () => {
  const sessionStore = createStorage();
  const submit = createOrderSubmitter({
    sessionStore,
    localStore: createStorage(),
    randomHex: () => 'stable-random',
    requestImpl: async () => ({ success: true }),
  });

  await assert.rejects(submit(payload), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 502);
    return true;
  });
  assert.ok(sessionStore.has('rezo_market_checkout_pending'));
});

test('checkout fails before sending when session storage is unavailable', async () => {
  let requests = 0;
  const submit = createOrderSubmitter({
    sessionStore: null,
    localStore: null,
    randomHex: () => 'random',
    requestImpl: async () => { requests += 1; return { order: { id: 'order-3' } }; },
  });

  await assert.rejects(submit(payload), /сохранить безопасный ключ заказа/);
  assert.equal(requests, 0);
});

test('changed basket or checkout details receive a new idempotency key', async () => {
  const sessionStore = createStorage();
  const keys = [];
  let sequence = 0;
  const submit = createOrderSubmitter({
    sessionStore,
    localStore: createStorage(),
    randomHex: () => `nonce-${++sequence}`,
    requestImpl: async (_path, options) => {
      keys.push(options.headers['Idempotency-Key']);
      return { order: { id: `order-${keys.length}` } };
    },
  });

  await submit(payload);
  await submit({ ...payload, items: [{ productId: 'product-2', quantity: 1 }] });
  await submit({ ...payload, phone: '+77000000001' });
  assert.equal(keys.length, 3);
  assert.notEqual(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2]);
});
