import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeKaspiImportRow,
  parseKaspiImageList,
  parseKaspiPrice,
} from '../../src/shop/catalog-import.service.js';

test('Kaspi price parser accepts KZT grouping and decimal separators', () => {
  assert.equal(parseKaspiPrice('1 299'), 1299);
  assert.equal(parseKaspiPrice('1 299,00 ₸'), 1299);
  assert.equal(parseKaspiPrice('1.299,00'), 1299);
  assert.equal(parseKaspiPrice('1,299.00'), 1299);
  assert.equal(parseKaspiPrice('1,299'), 1299);
  assert.equal(parseKaspiPrice('0'), null);
  assert.equal(parseKaspiPrice('не указана'), null);
});

test('Kaspi image list parser does not split URLs on letters', () => {
  const urls = parseKaspiImageList('https://cdn.kaspi.kz/img/item.png\nhttps://images.example.kz/photo.jpg');
  assert.deepEqual(urls, [
    'https://cdn.kaspi.kz/img/item.png',
    'https://images.example.kz/photo.jpg',
  ]);
});

test('Kaspi rows can use SKU as identity when the XML feed has no product URL', () => {
  const row = normalizeKaspiImportRow({
    sku: 'SKU-12345',
    title: 'Тестовый товар',
    category: 'Запчасти',
    price: '1 299,00',
    currency: 'KZT',
    available: 'yes',
    image_urls: ['https://cdn.kaspi.kz/item.jpg'],
  }, 1, new Map(), [{ id: 'parts', title: 'Запчасти', slug: 'parts' }]);

  assert.equal(row.sourceExternalId, 'SKU-12345');
  assert.equal(row.sourceUrl, null);
  assert.equal(row.price, 1299);
  assert.equal(row.stockQuantity, 1);
  assert.equal(row.categoryId, 'parts');
  assert.deepEqual(row.errors, []);
});
