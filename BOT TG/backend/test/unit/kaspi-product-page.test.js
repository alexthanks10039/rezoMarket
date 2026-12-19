import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKaspiProductPage } from '../../src/shop/integrations/kaspi/product-page.js';

const html = '<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","id":"105712676","productID":"105712676","name":"Портативная колонка Lenovo K3 черный","description":"<p>Усовершенствованный чип BT5.0 &amp; звук.</p>","brand":"Lenovo","image":"https://resources.cdn-kaspi.kz/img/test.jpg"}</script></head><body><dl class="specifications-list__spec"><dt><span class="specifications-list__spec-term-text">Тип</span></dt><dd class="specifications-list__spec-definition">стерео</dd></dl><dl class="specifications-list__spec"><dt><span class="specifications-list__spec-term-text">Время работы</span></dt><dd class="specifications-list__spec-definition">4 ч</dd></dl></body></html>';

test('parses Kaspi JSON-LD description and visible specifications', () => {
  const result = parseKaspiProductPage({
    html,
    expectedProductId: '105712676',
    sourceUrl: 'https://kaspi.kz/shop/p/portativnaja-kolonka-lenovo-k3-chernyi-105712676/',
  });
  assert.equal(result.title, 'Портативная колонка Lenovo K3 черный');
  assert.equal(result.brand, 'Lenovo');
  assert.equal(result.description, 'Усовершенствованный чип BT5.0 & звук.');
  assert.deepEqual(result.attributes, { Тип: 'стерео', 'Время работы': '4 ч' });
});

test('rejects a product ID mismatch and non-Kaspi URLs', () => {
  assert.throws(() => parseKaspiProductPage({ html, expectedProductId: '12345678' }), /ID mismatch/);
  assert.throws(() => parseKaspiProductPage({ html, expectedProductId: '105712676', sourceUrl: 'https://example.com/product' }), /not an allowed Kaspi/);
});


test('supports Kaspi /p/ links and Product entries inside JSON-LD @graph', () => {
  const graphHtml = '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","productID":"120475999","name":"Tesori d’Oriente кондиционер Талассотерапия 760 мл","description":"Кондиционер для белья","image":[{"url":"https://resources.cdn-kaspi.kz/img/tesori.jpg"}]}]}</script>';
  const result = parseKaspiProductPage({
    html: graphHtml,
    expectedProductId: '120475999',
    sourceUrl: 'https://kaspi.kz/p/konditsioner-tesori-120475999/',
  });
  assert.equal(result.title, 'Tesori d’Oriente кондиционер Талассотерапия 760 мл');
  assert.equal(result.image, 'https://resources.cdn-kaspi.kz/img/tesori.jpg');
  assert.equal(result.descriptionFound, true);
});

test('extracts all Kaspi gallery images from JSON-LD and lazy-loaded HTML images', () => {
  const galleryHtml = `<html><head><script type="application/ld+json">{"@type":"Product","productID":"120475999","name":"Tesori","description":"Полное описание","image":["https://resources.cdn-kaspi.kz/img/1.jpg","https://resources.cdn-kaspi.kz/img/2.jpg"]}</script><meta property="og:image" content="https://resources.cdn-kaspi.kz/img/3.jpg"></head><body><img data-src="https://resources.cdn-kaspi.kz/img/4.jpg"></body></html>`;
  const result = parseKaspiProductPage({
    html: galleryHtml,
    expectedProductId: '120475999',
    sourceUrl: 'https://kaspi.kz/p/tesori-120475999/',
  });
  assert.equal(result.images.length, 4);
  assert.equal(result.imagesFound, true);
  assert.equal(result.image, 'https://resources.cdn-kaspi.kz/img/1.jpg');
});

test('extracts category from Kaspi BreadcrumbList JSON-LD', () => {
  const categoryHtml = `<script type="application/ld+json">{"@graph":[{"@type":"BreadcrumbList","itemListElement":[{"position":1,"name":"Главная"},{"position":2,"name":"Бытовая химия"}]},{"@type":"Product","productID":"120475999","name":"Tesori","description":"Описание","image":"https://resources.cdn-kaspi.kz/img/tesori.jpg"}]}</script>`;
  const result = parseKaspiProductPage({
    html: categoryHtml,
    expectedProductId: '120475999',
    sourceUrl: 'https://kaspi.kz/p/tesori-120475999/',
  });
  assert.equal(result.category, 'Бытовая химия');
});
