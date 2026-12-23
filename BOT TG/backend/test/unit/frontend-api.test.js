import assert from 'node:assert/strict';
import { test } from 'node:test';

let capturedRequest;

globalThis.document = {
  querySelector: () => null,
};
globalThis.window = {
  location: {
    protocol: 'https:',
    origin: 'https://shop.example.test',
  },
};
globalThis.fetch = async (_url, options) => {
  capturedRequest = options;
  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

const api = await import('../../../../src/api.js');

test('authenticated JSON POST keeps both Content-Type and Authorization headers', async () => {
  await api.saveAccountAddress({
    recipientName: 'Test Customer',
    phone: '+77000000000',
    city: 'Almaty',
    address: 'Test street 1',
  }, 'customer-token');

  assert.equal(capturedRequest.method, 'POST');
  assert.equal(capturedRequest.headers['Content-Type'], 'application/json');
  assert.equal(capturedRequest.headers.Authorization, 'Bearer customer-token');
  assert.equal(JSON.parse(capturedRequest.body).recipientName, 'Test Customer');
});
