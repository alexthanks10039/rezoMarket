import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKaspiXmlOffer } from '../../src/shop/integrations/kaspi/xml-offer.js';

test('parses the selected ACTIVE.xml offer row into seller SKU, title, price and stock', () => {
  const xml = `<offer sku="120475999_939488747">
    <model>Tesori d’Oriente кондиционер Талассотерапия 760 мл</model>
    <brand>tesori-1</brand>
    <availabilities><availability available="yes" storeId="398005_PP1" preOrder="0" stockCount="2.0"/></availabilities>
    <cityprices><cityprice cityId="750000000">3100</cityprice></cityprices>
  </offer>`;
  assert.deepEqual(parseKaspiXmlOffer(xml), {
    sku: '120475999_939488747',
    title: 'Tesori d’Oriente кондиционер Талассотерапия 760 мл',
    brand: 'tesori-1',
    price: 3100,
    stockQuantity: 2,
  });
});

test('allows a missing stockCount but requires the Almaty price', () => {
  const xml = '<offer sku="123456789"><model>Товар</model><brand/><availabilities><availability available="yes"/></availabilities><cityprices><cityprice cityId="750000000">100</cityprice></cityprices></offer>';
  assert.deepEqual(parseKaspiXmlOffer(xml), {
    sku: '123456789', title: 'Товар', brand: '', price: 100, stockQuantity: null,
  });
  assert.throws(() => parseKaspiXmlOffer('<offer sku="123456789"><model>Товар</model></offer>'), /missing SKU, title or Almaty price/);
});
