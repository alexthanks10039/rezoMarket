import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttpClient, HttpError, mergeRequestOptions } from '../../src/http-client.js';

test('custom headers are merged without dropping defaults or request options', () => {
  const options = mergeRequestOptions({
    method: 'POST',
    headers: { Authorization: 'Bearer token', 'Idempotency-Key': 'checkout-1' },
    body: '{}',
  }, { Accept: 'application/json', 'Content-Type': 'application/json' });

  assert.equal(options.method, 'POST');
  assert.equal(options.body, '{}');
  assert.equal(options.headers.get('accept'), 'application/json');
  assert.equal(options.headers.get('content-type'), 'application/json');
  assert.equal(options.headers.get('authorization'), 'Bearer token');
  assert.equal(options.headers.get('idempotency-key'), 'checkout-1');
});

test('client returns parsed JSON for successful responses', async () => {
  const client = createHttpClient({
    baseUrl: 'https://shop.example',
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://shop.example/api/shop/profile');
      assert.equal(options.headers.get('authorization'), 'Bearer abc');
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  assert.deepEqual(await client.request('/api/shop/profile', {
    headers: { Authorization: 'Bearer abc' },
  }), { success: true });
});

test('client exposes safe structured HTTP errors', async () => {
  const client = createHttpClient({
    fetchImpl: async () => new Response(JSON.stringify({ message: 'Not allowed' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    }),
  });

  await assert.rejects(client.request('/private'), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 403);
    assert.equal(error.message, 'Not allowed');
    return true;
  });
});

test('client handles empty 204 responses', async () => {
  const client = createHttpClient({ fetchImpl: async () => new Response(null, { status: 204 }) });
  assert.equal(await client.request('/empty'), null);
});

test('client rejects malformed successful payloads', async () => {
  const client = createHttpClient({
    fetchImpl: async () => new Response('<html>not json</html>', { status: 200 }),
  });
  await assert.rejects(client.request('/broken'), /некорректный ответ/);
});

test('network failures are normalized without leaking implementation details', async () => {
  const client = createHttpClient({
    fetchImpl: async () => { throw new Error('socket secret/path'); },
  });
  await assert.rejects(client.request('/offline'), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 0);
    assert.match(error.message, /Проверьте подключение/);
    assert.doesNotMatch(error.message, /socket secret/);
    return true;
  });
});

test('client aborts requests that exceed the configured timeout', async () => {
  const client = createHttpClient({
    timeoutMs: 5,
    fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }),
  });

  await assert.rejects(client.request('/slow'), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 408);
    assert.match(error.message, /не ответил вовремя/);
    return true;
  });
});

test('client respects caller cancellation', async () => {
  const controller = new AbortController();
  const client = createHttpClient({
    timeoutMs: 1000,
    fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
      if (options.signal.aborted) {
        reject(new Error('aborted'));
        return;
      }
      options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }),
  });

  const pending = client.request('/cancelled', { signal: controller.signal });
  setTimeout(() => controller.abort(), 1);
  await assert.rejects(pending, (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 0);
    assert.match(error.message, /отменён/);
    return true;
  });
});

test('client omits JSON content type for bodyless requests', async () => {
  const client = createHttpClient({
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers.get('accept'), 'application/json');
      assert.equal(options.headers.has('content-type'), false);
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  await client.request('/api/shop/products');
});

test('client adds JSON content type only for string request bodies', async () => {
  const client = createHttpClient({
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers.get('content-type'), 'application/json');
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  await client.request('/api/shop/orders', { method: 'POST', body: '{}' });
});
