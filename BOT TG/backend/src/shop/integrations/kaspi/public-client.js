const MERCHANT_ID = '398005';
const CITY_ID = '750000000';
const SEARCH_URL = 'https://kaspi.kz/yml/product-view/pl/results';
const FILTERS_URL = 'https://kaspi.kz/yml/product-view/pl/filters';
const OFFERS_URL = 'https://kaspi.kz/yml/offer-view/offers';

const headers = {
  accept: 'application/json, text/plain, */*',
  'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
  'content-type': 'application/json; charset=UTF-8',
  'user-agent': 'Mozilla/5.0 (compatible; REZO-Market-Catalog-Importer/1.0)',
  referer: 'https://kaspi.kz/shop/',
  'x-ks-city': CITY_ID,
};

const requestJson = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Kaspi public endpoint returned HTTP ${response.status}`);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('json')) throw new Error('Kaspi public endpoint returned non-JSON response');
  return response.json();
};

const toImageUrl = (image) => {
  const raw = typeof image === 'string' ? image : image?.url || image?.src || image?.medium || image?.small;
  if (!raw) return null;
  try {
    const url = new URL(raw, 'https://kaspi.kz');
    return url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
};

const normalizeProduct = (product, offer) => {
  const merchantId = String(offer?.merchantId || '');
  const merchantSku = String(offer?.merchantSku || '').trim();
  const productId = String(product?.id || '').trim();
  if (merchantId !== MERCHANT_ID || !merchantSku || !productId) return null;
  const images = (Array.isArray(product.previewImages) ? product.previewImages : [])
    .map(toImageUrl).filter(Boolean);
  const shopLink = String(product.shopLink || '');
  const sourceUrl = shopLink.startsWith('/') ? `https://kaspi.kz${shopLink}` : shopLink;
  if (!/^https:\/\/kaspi\.kz\//i.test(sourceUrl)) return null;
  return {
    source: 'kaspi',
    merchantId,
    ownershipVerified: true,
    merchantSku,
    kaspiProductId: productId,
    configSku: String(product.configSku || ''),
    title: String(product.title || offer.title || '').trim(),
    brand: String(product.brand || '').trim(),
    description: '',
    source_category: String(product.categoryRu || product.category || product.categoryId || '').trim(),
    price: Number(offer.price ?? product.unitSalePrice ?? product.unitPrice) || null,
    currency: String(product.currency || 'KZT').toUpperCase(),
    image_urls: [...new Set(images)],
    attributes: {},
    source_url: sourceUrl,
    rawOffer: offer,
    rawProduct: product,
    raw: { product, offer },
  };
};

export const discoverKaspiMerchantOffers = async ({ limit = 10, page = 0 } = {}) => {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('limit must be between 1 and 50');
  if (!Number.isInteger(page) || page < 0 || page > 1000) throw new Error('page must be between 0 and 1000');

  const filtersUrl = new URL(FILTERS_URL);
  filtersUrl.search = new URLSearchParams({
    q: `:allMerchants:${MERCHANT_ID}`, text: '', all: 'false',
    sort: 'relevance', ui: 'd', i: '-1', c: CITY_ID,
  }).toString();
  const filters = await requestJson(filtersUrl);
  const total = Number(filters?.data?.total);
  const pageSize = Number(filters?.data?.limit);
  if (!Number.isFinite(total) || !Number.isFinite(pageSize) || pageSize < 1) {
    throw new Error('Kaspi did not return a valid merchant catalog total/page size');
  }

  const result = [];
  const rejected = [];
  const seenProductIds = new Set();
  let productsSeen = 0;
  let pagesFetched = 0;
  const maxDiscoveryPages = Math.min(5, Math.ceil(total / pageSize));

  for (let currentPage = page; currentPage < page + maxDiscoveryPages && result.length < limit; currentPage += 1) {
    const searchUrl = new URL(SEARCH_URL);
    searchUrl.search = new URLSearchParams({
      text: '', c: CITY_ID, sort: 'relevance', page: String(currentPage),
      q: `:allMerchants:${MERCHANT_ID}`,
    }).toString();
    const search = await requestJson(searchUrl);
    const products = Array.isArray(search?.data) ? search.data : [];
    pagesFetched += 1;
    productsSeen += products.length;
    if (!products.length) break;

    for (const product of products) {
      if (result.length >= limit) break;
      const productId = String(product?.id || '');
      if (!productId || seenProductIds.has(productId)) continue;
      seenProductIds.add(productId);
      try {
        const offerPayload = {
          cityId: CITY_ID, id: productId, merchantUID: [MERCHANT_ID],
          limit: 60, page: 0, sortOption: 'PRICE', installationId: '-1',
        };
        const offerResponse = await requestJson(`${OFFERS_URL}/${encodeURIComponent(productId)}`, {
          method: 'POST', body: JSON.stringify(offerPayload),
        });
        const ownOffers = (Array.isArray(offerResponse?.offers) ? offerResponse.offers : [])
          .filter((offer) => String(offer?.merchantId || '') === MERCHANT_ID);
        const normalized = ownOffers.map((offer) => normalizeProduct(product, offer)).filter(Boolean);
        if (!normalized.length) {
          rejected.push({ productId, reason: 'no_exact_rezo_offer_or_seller_sku' });
        } else {
          result.push(...normalized);
        }
      } catch (error) {
        rejected.push({ productId, reason: error.message });
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  return {
    merchantId: MERCHANT_ID,
    cityId: CITY_ID,
    catalogTotal: total,
    pageSize,
    page,
    productsSeen,
    pagesFetched,
    offers: result.slice(0, limit),
    rejected,
    complete: false,
    note: 'Limited sample only. This is not a full catalog snapshot.',
  };
};
