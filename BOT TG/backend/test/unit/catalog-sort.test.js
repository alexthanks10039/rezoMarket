import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCatalogItems } from '../../src/shop/catalog-sort.js';

const items = [
  { id: 'older', createdAt: '2026-01-01T00:00:00.000Z', price: 100, inStock: true, stockQty: 2 },
  { id: 'newer', createdAt: '2026-12-01T00:00:00.000Z', price: 50, inStock: false, stockQty: 0 },
  { id: 'unknown', createdAt: '2026-06-01T00:00:00.000Z', price: null, inStock: null, stockQty: null },
];

test('newest sort orders products by creation date descending', () => {
  assert.deepEqual(sortCatalogItems(items, 'newest').map((item) => item.id), ['newer', 'unknown', 'older']);
});

test('price sorts place unknown prices after priced products', () => {
  assert.deepEqual(sortCatalogItems(items, 'price_asc').map((item) => item.id), ['newer', 'older', 'unknown']);
  assert.deepEqual(sortCatalogItems(items, 'price_desc').map((item) => item.id), ['older', 'newer', 'unknown']);
});

test('stock sorts distinguish true, false and unknown availability', () => {
  assert.deepEqual(sortCatalogItems(items, 'in_stock').map((item) => item.id), ['older', 'newer', 'unknown']);
  assert.deepEqual(sortCatalogItems(items, 'stock_desc').map((item) => item.id), ['older', 'newer', 'unknown']);
});

test('sorting does not mutate the source collection', () => {
  const originalIds = items.map((item) => item.id);
  sortCatalogItems(items, 'newest');
  assert.deepEqual(items.map((item) => item.id), originalIds);
});
