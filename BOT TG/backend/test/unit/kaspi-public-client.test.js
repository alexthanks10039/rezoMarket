import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverKaspiMerchantOffers } from '../../src/shop/integrations/kaspi/public-client.js';

const json = (payload, status = 200, headers = {}) => new Response(JSON.stringify(payload), {
  status,
  headers: { 'content-type': 'application/json', ...headers },
});

test('fetches a server-side REZO offer, seller SKU, large image and category hierarchy', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('/pl/filters?')) return json({ data: { total: 859, limit: 12 } });
    if (String(url).includes('/pl/results?')) return json({ data: [{
      id: '120476063', configSku: '120476063', title: 'Test product',
      brand: 'Test brand', category: ['Автотовары', 'Аксессуары', 'Для салона'],
      shopLink: '/p/test-120476063/?c=750000000',
      previewImages: [{ large: 'https://resources.cdn-kaspi.kz/img/test-large.jpg' }],
    }] });
    if (String(url).includes('/offer-view/offers/120476063')) return json({ offers: [
      { merchantId: '777', merchantSku: 'FOREIGN', price: 1 },
      { merchantId: '398005', merchantName: 'REZO MARKET', merchantSku: '120476063_201890721', price: 2950 },
    ] });
    throw new Error(`Unexpected URL: ${url}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 1 });
    assert.equal(result.catalogTotal, 859);
    assert.equal(result.offers.length, 1);
    assert.equal(result.offers[0].merchantId, '398005');
    assert.equal(result.offers[0].merchantSku, '120476063_201890721');
    assert.equal(result.offers[0].rawOffer.merchantId, '398005');
    assert.equal(result.offers[0].ownershipVerified, true);
    assert.deepEqual(result.offers[0].image_urls, ['https://resources.cdn-kaspi.kz/img/test-large.jpg']);
    assert.equal(result.offers[0].source_category, 'Автотовары > Аксессуары > Для салона');
    assert.equal(result.offers[0].source_url, 'https://kaspi.kz/p/test-120476063/?c=750000000');
    assert.equal(result.complete, false);
    assert.equal(calls.length, 3);
  } finally { globalThis.fetch = originalFetch; }
});

test('does not accept an offer with missing seller SKU', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/pl/filters?')) return json({ data: { total: 1, limit: 12 } });
    if (String(url).includes('/pl/results?')) return json({ data: [{ id: '999', title: 'No seller SKU', shopLink: '/p/no-sku-999/' }] });
    return json({ offers: [{ merchantId: '398005', price: 100 }] });
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 1 });
    assert.equal(result.offers.length, 0);
    assert.equal(result.rejected[0].reason, 'no_exact_rezo_offer_or_seller_sku');
  } finally { globalThis.fetch = originalFetch; }
});

test('continues to the next catalog page to fill a verified sample', async () => {
  const originalFetch = globalThis.fetch;
  const seenPages = [];
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/pl/filters?')) return json({ data: { total: 13, limit: 12 } });
    if (value.includes('/pl/results?')) {
      const page = new URL(value).searchParams.get('page');
      seenPages.push(page);
      return page === '0'
        ? json({ data: [{ id: 'empty-offer', title: 'No offer', shopLink: '/p/no-offer/' }] })
        : json({ data: [{ id: 'valid-next-page', title: 'Verified offer', shopLink: '/p/verified-next-page/' }] });
    }
    if (value.includes('/offer-view/offers/empty-offer')) return json({ offers: [] });
    if (value.includes('/offer-view/offers/valid-next-page')) return json({ offers: [{ merchantId: '398005', merchantSku: 'SKU-NEXT', price: 150 }] });
    throw new Error(`Unexpected URL: ${value}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 13 });
    assert.deepEqual(seenPages, ['0', '1']);
    assert.equal(result.offers.length, 1);
    assert.equal(result.offers[0].merchantSku, 'SKU-NEXT');
    assert.equal(result.pagesFetched, 2);
  } finally { globalThis.fetch = originalFetch; }
});

test('stops immediately on 429 and exposes the server retry delay', async () => {
  const originalFetch = globalThis.fetch;
  let offerCalls = 0;
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/pl/filters?')) return json({ data: { total: 100, limit: 12 } });
    if (value.includes('/pl/results?')) return json({ data: [
      { id: 'rate-limited', title: 'Limited', shopLink: '/p/limited/' },
      { id: 'must-not-be-requested', title: 'Later', shopLink: '/p/later/' },
    ] });
    if (value.includes('/offer-view/offers/')) {
      offerCalls += 1;
      return json({ error: 'rate limited' }, 429, { 'retry-after': '3600' });
    }
    throw new Error(`Unexpected URL: ${value}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 2 });
    assert.equal(offerCalls, 1);
    assert.equal(result.rateLimited, true);
    assert.equal(result.retryAfterMs, 3600000);
    assert.equal(result.offers.length, 0);
    assert.equal(result.rejected.length, 1);
  } finally { globalThis.fetch = originalFetch; }
});


test('returns a resumable product cursor after 429 without retrying the blocked request', async () => {
  const originalFetch = globalThis.fetch;
  const requestedOffers = [];
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/pl/filters?')) return json({ data: { total: 24, limit: 12 } });
    if (value.includes('/pl/results?')) return json({ data: [
      { id: 'first', title: 'First', shopLink: '/p/first/' },
      { id: 'second', title: 'Second', shopLink: '/p/second/' },
    ] });
    if (value.includes('/offer-view/offers/')) {
      requestedOffers.push(value.split('/').pop());
      return json({ error: 'rate limited' }, 429, { 'retry-after': '1800' });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 2 });
    assert.deepEqual(requestedOffers, ['first']);
    assert.deepEqual(result.resume, { page: 0, productOffset: 0 });
    assert.equal(result.retryAfterMs, 1800000);
    assert.equal(result.retryAt !== null, true);
  } finally { globalThis.fetch = originalFetch; }
});

test('resumes within the same Kaspi page from the supplied product offset', async () => {
  const originalFetch = globalThis.fetch;
  const requestedOffers = [];
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/pl/filters?')) return json({ data: { total: 24, limit: 12 } });
    if (value.includes('/pl/results?')) return json({ data: [
      { id: 'already-processed', title: 'First', shopLink: '/p/first/' },
      { id: 'resume-here', title: 'Second', shopLink: '/p/second/' },
    ] });
    if (value.includes('/offer-view/offers/')) {
      const id = value.split('/').pop();
      requestedOffers.push(id);
      return json({ offers: [{ merchantId: '398005', merchantSku: `SKU-${id}`, price: 100 }] });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 1, page: 0, productOffset: 1 });
    assert.deepEqual(requestedOffers, ['resume-here']);
    assert.equal(result.offers[0].merchantSku, 'SKU-resume-here');
  } finally { globalThis.fetch = originalFetch; }
});


test('uses a conservative one-minute cooldown when Kaspi omits Retry-After', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/pl/filters?')) return json({ data: { total: 12, limit: 12 } });
    if (value.includes('/pl/results?')) return json({ data: [{ id: 'limited', title: 'Limited', shopLink: '/p/limited/' }] });
    if (value.includes('/offer-view/offers/')) return json({ error: 'rate limited' }, 429);
    throw new Error(`Unexpected URL: ${url}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 1 });
    assert.equal(result.rateLimited, true);
    assert.equal(result.retryAfterMs, 60000);
  } finally { globalThis.fetch = originalFetch; }
});


test('returns a resumable cursor when the initial Kaspi filters request is rate limited', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return json({ error: 'rate limited' }, 429, { 'retry-after': '120' });
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 5, page: 3, productOffset: 2 });
    assert.equal(calls, 1);
    assert.equal(result.rateLimited, true);
    assert.equal(result.retryAfterMs, 120000);
    assert.deepEqual(result.resume, { page: 3, productOffset: 2 });
    assert.deepEqual(result.offers, []);
  } finally { globalThis.fetch = originalFetch; }
});


test('returns the next product cursor after a successful limited sample', async () => {
  const originalFetch = globalThis.fetch;
  const requestedOffers = [];
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/pl/filters?')) return json({ data: { total: 24, limit: 12 } });
    if (value.includes('/pl/results?')) return json({ data: [
      { id: 'sample-one', title: 'First', shopLink: '/p/first/' },
      { id: 'sample-two', title: 'Second', shopLink: '/p/second/' },
    ] });
    if (value.includes('/offer-view/offers/')) {
      const id = value.split('/').pop();
      requestedOffers.push(id);
      return json({ offers: [{ merchantId: '398005', merchantSku: `SKU-${id}`, price: 100 }] });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  try {
    const result = await discoverKaspiMerchantOffers({ limit: 1 });
    assert.deepEqual(requestedOffers, ['sample-one']);
    assert.equal(result.offers.length, 1);
    assert.deepEqual(result.resume, { page: 0, productOffset: 1 });
  } finally { globalThis.fetch = originalFetch; }
});
