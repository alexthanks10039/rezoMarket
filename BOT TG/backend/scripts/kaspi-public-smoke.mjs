const merchantId = '398005';
const productId = '120476063';
const cityId = '750000000';
const headers = {
  'accept': 'application/json, text/plain, */*',
  'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
  'content-type': 'application/json; charset=UTF-8',
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'referer': 'https://kaspi.kz/shop/',
  'x-ks-city': cityId,
};

async function requestJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) }, signal: AbortSignal.timeout(15000) });
  const body = await response.text();
  if (!response.ok) {
    console.log(JSON.stringify({ url, status: response.status, bodyPreview: body.slice(0, 300) }));
    return null;
  }
  try { return JSON.parse(body); }
  catch {
    console.log(JSON.stringify({ url, status: response.status, contentType: response.headers.get('content-type'), bodyPreview: body.slice(0, 300) }));
    return null;
  }
}


async function probeSearch(label, params) {
  const url = new URL('https://kaspi.kz/yml/product-view/pl/results');
  url.search = new URLSearchParams({ c: cityId, sort: 'relevance', page: '0', ...params }).toString();
  console.log(label + '_REQUEST', url.toString());
  const result = await requestJson(url);
  if (!result) return;
  const rows = Array.isArray(result.data) ? result.data : [];
  console.log(label + '_RESULT', JSON.stringify({
    topLevelKeys: Object.keys(result),
    resultCount: rows.length,
    firstProduct: rows[0] ? {
      id: rows[0].id, configSku: rows[0].configSku, title: rows[0].title,
      bestMerchant: rows[0].bestMerchant, categoryId: rows[0].categoryId,
    } : null,
    lastProductId: rows.length ? rows[rows.length - 1].id : null,
  }));
  return rows;
}

const searchUrl = new URL('https://kaspi.kz/yml/product-view/pl/results');
searchUrl.search = new URLSearchParams({
  text: productId,
  c: cityId,
  sort: 'relevance',
  page: '0',
  q: `:allMerchants:${merchantId}`,
}).toString();

console.log('SEARCH_REQUEST', searchUrl.toString());
const search = await requestJson(searchUrl);
if (search) {
  const rows = Array.isArray(search.data) ? search.data : [];
  console.log('SEARCH_RESULT', JSON.stringify({
    topLevelKeys: Object.keys(search),
    resultCount: rows.length,
    matchingProductIds: rows.filter(x => String(x.id || x.productId || '') === productId).map(x => ({
      id: x.id, configSku: x.configSku, title: x.title, shopLink: x.shopLink,
      bestMerchant: x.bestMerchant, categoryId: x.categoryId,
    })),
    firstResultKeys: rows[0] ? Object.keys(rows[0]) : [],
  }));
}


const page0 = await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_0', { text: '', q: `:allMerchants:${merchantId}`, page: '0' });
await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_1', { text: '', q: `:allMerchants:${merchantId}`, page: '1' });
await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_2', { text: '', q: `:allMerchants:${merchantId}`, page: '2' });
await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_10', { text: '', q: `:allMerchants:${merchantId}`, page: '10' });
const lastPage = await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_71', { text: '', q: `:allMerchants:${merchantId}`, page: '71' });
const beyondLastPage = await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_72', { text: '', q: `:allMerchants:${merchantId}`, page: '72' });

const filtersUrl = new URL('https://kaspi.kz/yml/product-view/pl/filters');
filtersUrl.search = new URLSearchParams({
  q: `:allMerchants:${merchantId}`, text: '', all: 'false',
  sort: 'relevance', ui: 'd', i: '-1', c: cityId,
}).toString();
console.log('MERCHANT_FILTERS_REQUEST', filtersUrl.toString());
const filters = await requestJson(filtersUrl);
if (filters) {
  const tree = filters.data?.treeCategory;
  console.log('MERCHANT_FILTERS_RESULT', JSON.stringify({
    topLevelKeys: Object.keys(filters),
    dataKeys: Object.keys(filters.data || {}),
    treeKeys: Object.keys(tree || {}),
    total: filters.data?.total,
    limit: filters.data?.limit,
    treeItemCount: Array.isArray(tree?.items) ? tree.items.length : null,
    categoryCountSum: Array.isArray(tree?.items) ? tree.items.reduce((sum, x) => sum + Number(x.count || 0), 0) : null,
    treeItems: Array.isArray(tree?.items) ? tree.items.map(x => ({ id: x.id, title: x.title, count: x.count })) : null,
    expectedPageCount: filters.data?.total && filters.data?.limit ? Math.ceil(filters.data.total / filters.data.limit) : null,
    lastPageCount: lastPage?.length ?? null,
    beyondLastPageCount: beyondLastPage?.length ?? null,
  }));
}


if (Array.isArray(page0)) {
  const sample = page0.slice(0, 10);
  console.log('TEN_PRODUCT_OFFER_CHECK_START', JSON.stringify(sample.map(x => ({ id: x.id, title: x.title, brand: x.brand, category: x.category, categoryRu: x.categoryRu, categoryId: x.categoryId, shopLink: x.shopLink, previewImages: x.previewImages, stock: x.stock, unitPrice: x.unitPrice, unitSalePrice: x.unitSalePrice, bestMerchant: x.bestMerchant }))));
  for (const item of sample) {
    const url = `https://kaspi.kz/yml/offer-view/offers/${encodeURIComponent(item.id)}`;
    const response = await requestJson(url, {
      method: 'POST',
      body: JSON.stringify({
        cityId, id: String(item.id), merchantUID: [merchantId],
        limit: 60, page: 0, sortOption: 'PRICE', installationId: '-1',
      }),
    });
    const offers = Array.isArray(response?.offers) ? response.offers : [];
    const own = offers.filter(x => String(x.merchantId || '') === merchantId);
    console.log('TEN_PRODUCT_OFFER_CHECK', JSON.stringify({
      productId: item.id, title: item.title, offersReturned: offers.length,
      ownOfferCount: own.length,
      ownOffers: own.map(x => ({ merchantId: x.merchantId, merchantName: x.merchantName, merchantSku: x.merchantSku, title: x.title, price: x.price, delivery: x.delivery, availabilityDate: x.availabilityDate, pickup: x.pickup, kaspiDelivery: x.kaspiDelivery })),
    }));
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

const offersUrl = `https://kaspi.kz/yml/offer-view/offers/${productId}`;
console.log('OFFERS_REQUEST', offersUrl);
const offersPayload = {
  cityId, id: productId, merchantUID: [merchantId],
  limit: 60, page: 0, sortOption: 'PRICE', installationId: '-1',
};
const offersResponse = await requestJson(offersUrl, {
  method: 'POST',
  body: JSON.stringify(offersPayload),
});
if (offersResponse) {
  const offers = Array.isArray(offersResponse.offers) ? offersResponse.offers : [];
  const own = offers.filter(x => String(x.merchantId || '') === merchantId);
  console.log('OFFERS_RESULT', JSON.stringify({
    topLevelKeys: Object.keys(offersResponse),
    offersCount: offers.length,
    exactMerchantOffers: own.length,
    ownOffers: own.map(x => ({
      merchantId: x.merchantId, merchantName: x.merchantName,
      merchantSku: x.merchantSku, price: x.price,
    })),
    firstOfferKeys: offers[0] ? Object.keys(offers[0]) : [],
  }));
}
