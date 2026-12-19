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


await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_0', { text: '', q: `:allMerchants:${merchantId}`, page: '0' });
await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_1', { text: '', q: `:allMerchants:${merchantId}`, page: '1' });
await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_2', { text: '', q: `:allMerchants:${merchantId}`, page: '2' });
await probeSearch('MERCHANT_EMPTY_TEXT_PAGE_10', { text: '', q: `:allMerchants:${merchantId}`, page: '10' });
await probeSearch('MERCHANT_CATEGORY_PAGE_0', { text: '', q: `:category:02616:allMerchants:${merchantId}:availableInZones:Magnum_ZONE1`, page: '0' });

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
    treeItems: Array.isArray(tree?.items) ? tree.items.slice(0, 10).map(x => ({ id: x.id, title: x.title, count: x.count })) : null,
  }));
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
