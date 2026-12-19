import test from 'node:test';
import assert from 'node:assert/strict';
import { validateKaspiImportRow } from '../../src/shop/catalog-import.service.js';

const validRow = {
  merchantId: '398005',
  merchantSku: '120476063_201890721',
  kaspiProductId: '120476063',
  ownershipVerified: true,
  rawOffer: { merchantId: '398005', merchantSku: '120476063_201890721' },
};

test('accepts only an explicitly verified REZO offer with seller SKU', () => {
  const result = validateKaspiImportRow(validRow, '398005');
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.merchantSku, '120476063_201890721');
});

test('rejects an offer belonging to another merchant', () => {
  const result = validateKaspiImportRow({ ...validRow, merchantId: '777' }, '398005');
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('kaspi_merchant_mismatch'));
});

test('rejects an offer without explicit ownership verification', () => {
  const result = validateKaspiImportRow({ ...validRow, ownershipVerified: false }, '398005');
  assert.ok(result.errors.includes('kaspi_ownership_not_verified'));
});

test('does not treat generic sku as merchantSku', () => {
  const result = validateKaspiImportRow({ ...validRow, merchantSku: undefined, sku: '120476063_201890721' }, '398005');
  assert.ok(result.errors.includes('kaspi_merchant_sku_missing_or_mismatch'));
});

test('requires a Kaspi product ID separately from seller SKU', () => {
  const result = validateKaspiImportRow({ ...validRow, kaspiProductId: undefined }, '398005');
  assert.ok(result.errors.includes('kaspi_product_id_missing'));
});

test('rejects when the raw seller offer does not belong to REZO', () => {
  const result = validateKaspiImportRow({ ...validRow, rawOffer: { merchantId: '777', merchantSku: validRow.merchantSku } }, '398005');
  assert.ok(result.errors.includes('kaspi_merchant_mismatch'));
});

test('rejects when normalized seller SKU differs from raw seller offer', () => {
  const result = validateKaspiImportRow({ ...validRow, merchantSku: 'OTHER-SKU' }, '398005');
  assert.ok(result.errors.includes('kaspi_merchant_sku_missing_or_mismatch'));
});

test('rejects when raw seller offer evidence is absent', () => {
  const result = validateKaspiImportRow({ ...validRow, rawOffer: undefined }, '398005');
  assert.ok(result.errors.includes('kaspi_raw_offer_missing'));
});
