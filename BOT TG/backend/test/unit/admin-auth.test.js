import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canAccess } from '../../src/modules/shared/admin-auth.js';

test('owner can access every admin route', () => {
  assert.equal(canAccess('owner', 'DELETE', '/api/admin/shop/settings'), true);
  assert.equal(canAccess('owner', 'POST', '/api/admin/shop/imports/123/approve'), true);
});

test('manager can work with commerce, CRM and automation', () => {
  assert.equal(canAccess('manager', 'PATCH', '/api/admin/shop/orders/order_1/status'), true);
  assert.equal(canAccess('manager', 'POST', '/api/admin/shop/customers/customer_1/notes'), true);
  assert.equal(canAccess('manager', 'PATCH', '/api/admin/shop/automation/tasks/task_1'), true);
  assert.equal(canAccess('manager', 'PATCH', '/api/admin/shop/products/product_1'), true);
});

test('manager cannot change owner-only settings, channels, imports or audit history', () => {
  for (const path of [
    '/api/admin/shop/settings',
    '/api/admin/shop/settings/payment',
    '/api/admin/shop/channels/website',
    '/api/admin/shop/imports',
    '/api/admin/shop/imports/123/approve',
    '/api/admin/shop/history',
  ]) {
    assert.equal(canAccess('manager', 'GET', path), false, `GET ${path}`);
    assert.equal(canAccess('manager', 'POST', path), false, `POST ${path}`);
  }
  assert.equal(canAccess('manager', 'DELETE', '/api/admin/shop/products/product_1'), false);
});

test('editor is limited to content pages, media upload and read-only session', () => {
  assert.equal(canAccess('editor', 'GET', '/api/admin/shop/session'), true);
  assert.equal(canAccess('editor', 'GET', '/api/admin/shop/pages'), true);
  assert.equal(canAccess('editor', 'POST', '/api/admin/shop/pages'), true);
  assert.equal(canAccess('editor', 'PATCH', '/api/admin/shop/pages/page_1'), true);
  assert.equal(canAccess('editor', 'POST', '/api/admin/shop/media'), true);
  assert.equal(canAccess('editor', 'DELETE', '/api/admin/shop/pages/page_1'), false);
  assert.equal(canAccess('editor', 'PATCH', '/api/admin/shop/orders/order_1/status'), false);
  assert.equal(canAccess('editor', 'POST', '/api/admin/shop/session/rotate'), false);
});

test('unknown roles and unknown future routes are denied by default', () => {
  assert.equal(canAccess('unknown', 'GET', '/api/admin/shop/orders'), false);
  assert.equal(canAccess('manager', 'POST', '/api/admin/shop/new-sensitive-endpoint'), false);
});


test('Kaspi import jobs remain owner-only for create, run, list and preview approval', () => {
  const paths = [
    '/api/admin/shop/imports/kaspi/jobs',
    '/api/admin/shop/imports/kaspi/jobs/job_1',
    '/api/admin/shop/imports/kaspi/jobs/job_1/run',
    '/api/admin/shop/imports/batch_1/approve',
  ];
  for (const path of paths) {
    assert.equal(canAccess('owner', 'GET', path), true, `owner GET ${path}`);
    assert.equal(canAccess('owner', 'POST', path), true, `owner POST ${path}`);
    assert.equal(canAccess('manager', 'GET', path), false, `manager GET ${path}`);
    assert.equal(canAccess('manager', 'POST', path), false, `manager POST ${path}`);
    assert.equal(canAccess('editor', 'GET', path), false, `editor GET ${path}`);
    assert.equal(canAccess('editor', 'POST', path), false, `editor POST ${path}`);
  }
});
