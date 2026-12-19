import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverMerchantCatalog, assertCompleteMerchantSnapshot, assertImportableMerchantSnapshot } from '../../src/shop/integrations/kaspi/merchant-catalog.js';

test('keeps only offers belonging to configured merchant', async () => {
  const snapshot = await discoverMerchantCatalog({
    merchantId: 'rezo-merchant',
    fetchPage: async () => ({
      items: [{
        id: 'product-1',
        title: 'Bearing',
        images: ['https://cdn.example/image.jpg'],
        offers: [
          { merchantId: 'rezo-merchant', merchantSku: 'R-001', price: 1200 },
          { merchantId: 'other-merchant', merchantSku: 'X-001', price: 1100 },
        ],
      }],
      hasMore: false,
    }),
  });
  assert.equal(snapshot.offerCount, 1);
  assert.equal(snapshot.offers[0].merchantId, 'rezo-merchant');
  assert.equal(snapshot.offers[0].merchantSku, 'R-001');
  assert.equal(assertCompleteMerchantSnapshot(snapshot, 'rezo-merchant'), true);
  assert.equal(assertImportableMerchantSnapshot(snapshot, 'rezo-merchant'), true);
});

test('does not silently accept incomplete pagination', async () => {
  await assert.rejects(() => discoverMerchantCatalog({
    merchantId: 'rezo-merchant',
    maxPages: 1,
    fetchPage: async ({ page }) => ({
      items: [],
      hasMore: page === 1,
      nextCursor: 'cursor-1',
    }),
  }), /exceeded maxPages/);
});

test('rejects repeated pagination cursor', async () => {
  await assert.rejects(() => discoverMerchantCatalog({
    merchantId: 'rezo-merchant',
    fetchPage: async () => ({ items: [], hasMore: true, nextCursor: 'same' }),
  }), /missing or repeated/);
});

test('requires merchant ID and a verified transport', async () => {
  await assert.rejects(() => discoverMerchantCatalog({}), /KASPI_MERCHANT_ID/);
  await assert.rejects(() => discoverMerchantCatalog({ merchantId: 'x' }), /verified fetchPage/);
});


test('blocks import when seller SKU is missing even if product ID exists', async () => {
  const snapshot = await discoverMerchantCatalog({
    merchantId: '398005',
    fetchPage: async () => ({
      items: [{ id: '120476063', title: 'Bearing', offers: [
        { merchantId: '398005', sku: '120476063', price: 1200 },
      ] }],
      hasMore: false,
    }),
  });
  assert.equal(assertCompleteMerchantSnapshot(snapshot, '398005'), true);
  assert.throws(() => assertImportableMerchantSnapshot(snapshot, '398005'), /merchantSku.*blocked/);
});

test('does not treat generic seller sku/code as verified merchantSku', async () => {
  const snapshot = await discoverMerchantCatalog({
    merchantId: '398005',
    fetchPage: async () => ({
      items: [{ id: '120476063', title: 'Bearing', offers: [
        { merchantId: '398005', code: '120476063_201890721', price: 1200 },
      ] }],
      hasMore: false,
    }),
  });
  assert.equal(snapshot.offers[0].merchantSku, null);
  assert.throws(() => assertImportableMerchantSnapshot(snapshot, '398005'), /merchantSku.*blocked/);
});
