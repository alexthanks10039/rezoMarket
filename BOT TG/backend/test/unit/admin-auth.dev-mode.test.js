import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdminKey } from '../../src/modules/shared/admin-auth.js';

const runMiddleware = (headers = {}) => {
  const req = { headers: { host: 'localhost:4173', ...headers }, method: 'DELETE', originalUrl: '/api/admin/shop/products/123' };
  const res = {
    statusCode: 200,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
  let nextCalled = false;
  requireAdminKey(req, res, () => { nextCalled = true; });
  return { req, res, nextCalled };
};

test('Dev Mode is denied unless explicitly enabled', () => {
  process.env.REZO_DEV_MODE = 'false';
  process.env.REZO_ENVIRONMENT = 'preview';
  const result = runMiddleware({ 'x-admin-dev-mode': 'true' });
  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test('Dev Mode grants owner access in explicitly enabled preview', () => {
  process.env.REZO_DEV_MODE = 'true';
  process.env.REZO_ENVIRONMENT = 'preview';
  const result = runMiddleware({ 'x-admin-dev-mode': 'true' });
  assert.equal(result.nextCalled, true);
  assert.equal(result.req.adminRole, 'owner');
  assert.equal(result.req.adminDevMode, true);
});

test('Dev Mode is always denied in production', () => {
  process.env.REZO_DEV_MODE = 'true';
  process.env.REZO_ENVIRONMENT = 'production';
  const result = runMiddleware({ 'x-admin-dev-mode': 'true' });
  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});
test('Dev Mode is denied for non-local hosts', () => {
  process.env.REZO_DEV_MODE = 'true';
  process.env.REZO_ENVIRONMENT = 'development';
  const result = runMiddleware({ host: '192.168.1.20:4173', 'x-admin-dev-mode': 'true' });
  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});
