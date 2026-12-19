import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseKaspiXmlFeed } from '../../src/shop/catalog-import.service.js';

test('parses the complete ACTIVE.xml feed without losing seller SKU, price or stock', async () => {
  const fixture = fileURLToPath(new URL('../../../../ACTIVE.xml', import.meta.url));
  const xml = await readFile(fixture, 'utf8');
  const feed = parseKaspiXmlFeed(xml);
  assert.equal(feed.merchantId, '398005');
  assert.equal(feed.rows.length, 1323);
  assert.equal(new Set(feed.rows.map((row) => row.sku)).size, 1323);
  assert.ok(feed.rows.every((row) => row.sku && row.price > 0));
  assert.equal(feed.rows.filter((row) => !row.title).length, 1);
  assert.ok(feed.rows.every((row) => Number.isInteger(row.stock_quantity) && row.stock_quantity >= 0));
  assert.ok(feed.rows.every((row) => Array.isArray(row.store_ids)));
  assert.ok(feed.rows.some((row) => row.store_ids.includes('398005_PP1')));
  assert.equal(feed.rows.find((row) => row.sku === '120475999_939488747')?.price, 3100);
  assert.equal(feed.rows.find((row) => row.sku === '120475999_939488747')?.stock_quantity, 2);
  assert.equal(feed.rows[2]?.price, 890);
  assert.equal(feed.rows[2]?.stock_quantity, 30);
});

test('preserves storeId and preOrder fields from availability nodes', () => {
  const xml = `<kaspi_catalog date="2026-12-19"><company>398005</company><merchantid>398005</merchantid><offers><offer sku="SKU-1"><model>Test item</model><brand>Test</brand><availabilities><availability available="yes" storeId="398005_PP1" preOrder="1" stockCount="3"/></availabilities><cityprices><cityprice cityId="750000000">890</cityprice></cityprices></offer></offers></kaspi_catalog>`;
  const row = parseKaspiXmlFeed(xml).rows[0];
  assert.deepEqual(row.store_ids, ['398005_PP1']);
  assert.equal(row.pre_order, true);
  assert.equal(row.price, 890);
  assert.equal(row.stock_quantity, 3);
});
