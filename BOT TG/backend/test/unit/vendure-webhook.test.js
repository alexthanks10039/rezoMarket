import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { verifyVendureSignature } from '../../src/modules/integrations/vendure/vendure.webhooks.js';

const originalSecret = process.env.VENDURE_WEBHOOK_SECRET;

const withSecret = async (secret, callback) => {
  if (secret === undefined) delete process.env.VENDURE_WEBHOOK_SECRET;
  else process.env.VENDURE_WEBHOOK_SECRET = secret;
  try {
    await callback();
  } finally {
    if (originalSecret === undefined) delete process.env.VENDURE_WEBHOOK_SECRET;
    else process.env.VENDURE_WEBHOOK_SECRET = originalSecret;
  }
};

test('Vendure webhook rejects missing and placeholder secrets', async () => {
  await withSecret(undefined, async () => {
    assert.equal(verifyVendureSignature({ headers: {}, rawBody: '{}' }), false);
  });
  await withSecret('change_me_vendure_webhook_secret', async () => {
    assert.equal(verifyVendureSignature({ headers: {}, rawBody: '{}' }), false);
  });
  await withSecret('short-secret', async () => {
    assert.equal(verifyVendureSignature({ headers: {}, rawBody: '{}' }), false);
  });
});

test('Vendure webhook accepts only a valid HMAC signature', async () => {
  const secret = 'a'.repeat(64);
  const rawBody = '{"event":"product.updated"}';
  const signature = createHmac('sha256', secret).update(rawBody).digest('hex');
  await withSecret(secret, async () => {
    assert.equal(verifyVendureSignature({
      headers: { 'x-vendure-signature': `sha256=${signature}` },
      rawBody,
    }), true);
    assert.equal(verifyVendureSignature({
      headers: { 'x-vendure-signature': '0'.repeat(64) },
      rawBody,
    }), false);
  });
});
