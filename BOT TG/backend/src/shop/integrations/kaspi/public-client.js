const MERCHANT_ID = '398005';
const CITY_ID = '750000000';
const SEARCH_URL = 'https://kaspi.kz/yml/product-view/pl/results';
const FILTERS_URL = 'https://kaspi.kz/yml/product-view/pl/filters';
const OFFERS_URL = 'https://kaspi.kz/yml/offer-view/offers';
import { fetchKaspiProductPageDetails } from './product-page.js';
const MAX_RETRIES = 2;

const headers = {
  accept: 'application/json, text/plain, */*',
  'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
  'content-type': 'application/json; charset=UTF-8',
  'user-agent': 'Mozilla/5.0 (compatible; REZO-Market-Catalog-Importer/1.0)',
  referer: 'https://kaspi.kz/shop/',
  'x-ks-city': CITY_ID,
};

const retryDelay = (response, attempt, fallbackBaseMs = 1000) => {
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const parsed = Number.isFinite(seconds)
      ? seconds * 1000
      : Math.max(0, Date.parse(retryAfter) - Date.now());
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return fallbackBaseMs * (2 ** attempt);
};

const requestJson = async (url, options = {}) => {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('json')) throw new Error('Kaspi public endpoint returned non-JSON response');
      return response.json();
    }
    const error = new Error(`Kaspi public endpoint returned HTTP ${response.status}`);
    error.status = response.status;
    if (response.status === 429) {
      error.retryAfterMs = retryDelay(response, attempt, 60000);
      error.rateLimited = true;
      throw error;
    }
    const retryable = [500, 502, 503, 504].includes(response.status);
    if (!retryable || attempt >= MAX_RETRIES) throw error;
    const delay = retryDelay(response, attempt);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  }
};

const toImageUrl = (image) => {
  const raw = typeof image === 'string'
    ? image
    : image?.url || image?.src || image?.large || image?.medium || image?.small;
  if (!raw) return null;
  try {
    const url = new URL(raw, 'https://kaspi.kz');
    return url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
};

const normalizeCategory = (product) => {
  const raw = product?.categoryRu ?? product?.category ?? product?.categoryId ?? '';
  if (Array.isArray(raw)) return raw.map((part) => String(part || '').trim()).filter(Boolean).join(' > ');
  if (raw && typeof raw === 'object') {
    const parts = [raw.parent, raw.name, raw.title].filter(Boolean).map(String);
    return parts.join(' > ');
  }
  return String(raw).trim();
};

const normalizeProduct = (product, offer) => {
  const merchantId = String(offer?.merchantId || '');
  const merchantSku = String(offer?.merchantSku || '').trim();
  const productId = String(product?.id || '').trim();
  if (merchantId !== MERCHANT_ID || !merchantSku || !productId) return null;
  const sourceImages = [
    ...(Array.isArray(product.previewImages) ? product.previewImages : []),
    ...(Array.isArray(product.images) ? product.images : []),
    ...(Array.isArray(product.imageUrls) ? product.imageUrls : []),
  ];
  const images = [...new Set(sourceImages.map(toImageUrl).filter(Boolean))];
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
    description: String(product.description || '').trim(),
    source_category: normalizeCategory(product),
    price: Number(offer.price ?? product.unitSalePrice ?? product.unitPrice) || null,
    currency: String(product.currency || 'KZT').toUpperCase(),
    image_urls: [...new Set(images)],
    attributes: product.attributes && typeof product.attributes === 'object' ? product.attributes : {},
    source_url: sourceUrl,
    rawOffer: offer,
    rawProduct: product,
    raw: { product, offer },
  };
};

export const discoverKaspiMerchantOffers = async ({ limit = 10, page = 0, productOffset = 0, includeDetails = false } = {}) => {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1400) throw new Error('limit must be between 1 and 1400');
  if (!Number.isInteger(page) || page < 0 || page > 1000) throw new Error('page must be between 0 and 1000');
  if (!Number.isInteger(productOffset) || productOffset < 0 || productOffset > 100) throw new Error('productOffset must be between 0 and 100');
  if (includeDetails && limit > 10) throw new Error('Product-page enrichment is capped at 10 products per run');

  const filtersUrl = new URL(FILTERS_URL);
  filtersUrl.search = new URLSearchParams({
    q: `:allMerchants:${MERCHANT_ID}`, text: '', all: 'false',
    sort: 'relevance', ui: 'd', i: '-1', c: CITY_ID,
  }).toString();
  let filters;
  try {
    filters = await requestJson(filtersUrl);
  } catch (error) {
    if (error.status === 429 || error.rateLimited) {
      return {
        merchantId: MERCHANT_ID,
        cityId: CITY_ID,
        catalogTotal: null,
        pageSize: null,
        page,
        productsSeen: 0,
        pagesFetched: 0,
        offers: [],
        rejected: [],
        rateLimited: true,
        retryAfterMs: error.retryAfterMs ?? 60000,
        retryAt: new Date(Date.now() + (error.retryAfterMs ?? 60000)).toISOString(),
        resume: { page, productOffset },
        includeDetails,
        detailsEnriched: 0,
        detailErrors: [],
        complete: false,
        note: 'Kaspi rate limit reached while reading catalog filters. No import preview was created.',
      };
    }
    throw error;
  }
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
  let rateLimited = false;
  let retryAfterMs = null;
  let detailsEnriched = 0;
  const detailErrors = [];
  let resumePage = page;
  let resumeProductOffset = productOffset;
  const remainingPages = Math.max(0, Math.ceil(total / pageSize) - page);
  const maxDiscoveryPages = Math.min(remainingPages, Math.max(1, Math.ceil(limit / pageSize)));

  for (let currentPage = page; currentPage < page + maxDiscoveryPages && result.length < limit && !rateLimited; currentPage += 1) {
    const searchUrl = new URL(SEARCH_URL);
    searchUrl.search = new URLSearchParams({
      text: '', c: CITY_ID, sort: 'relevance', page: String(currentPage),
      q: `:allMerchants:${MERCHANT_ID}`,
    }).toString();
    let search;
    try {
      search = await requestJson(searchUrl);
    } catch (error) {
      if (error.status === 429 || error.rateLimited) {
        rateLimited = true;
        retryAfterMs = error.retryAfterMs ?? null;
        resumePage = currentPage;
        resumeProductOffset = currentPage === page ? productOffset : 0;
        break;
      }
      throw error;
    }
    const products = Array.isArray(search?.data) ? search.data : [];
    pagesFetched += 1;
    productsSeen += products.length;
    if (!products.length) break;

    for (let productIndex = 0; productIndex < products.length; productIndex += 1) {
      if (rateLimited) break;
      if (currentPage === page && productIndex < productOffset) continue;
      const product = products[productIndex];
      const productId = String(product?.id || '');
      if (!productId || seenProductIds.has(productId)) {
        resumePage = currentPage;
        resumeProductOffset = productIndex + 1;
        continue;
      }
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
          for (const item of normalized) {
            if (includeDetails && result.length < limit) {
              try {
                const details = await fetchKaspiProductPageDetails({
                  productId: item.kaspiProductId,
                  sourceUrl: item.source_url,
                });
                item.description = details.description || item.description;
                item.attributes = Object.keys(details.attributes).length ? details.attributes : item.attributes;
                item.detailSource = 'public_product_page';
                item.detailsEnriched = Boolean(item.description || Object.keys(item.attributes || {}).length);
                if (item.detailsEnriched) detailsEnriched += 1;
              } catch (detailError) {
                detailErrors.push({ productId: item.kaspiProductId, reason: detailError.message });
                if (detailError.status === 429 || detailError.rateLimited) {
                  rateLimited = true;
                  retryAfterMs = detailError.retryAfterMs ?? null;
                  resumePage = currentPage;
                  resumeProductOffset = productIndex;
                }
              }
              if (!rateLimited) await new Promise((resolve) => setTimeout(resolve, 750));
            }
            result.push(item);
          }
        }
      } catch (error) {
        rejected.push({ productId, reason: error.message });
        if (error.status === 429 || error.rateLimited) {
          rateLimited = true;
          retryAfterMs = error.retryAfterMs ?? null;
          resumePage = currentPage;
          resumeProductOffset = productIndex;
        }
      }
      if (!rateLimited) {
        resumePage = currentPage;
        resumeProductOffset = productIndex + 1;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (result.length >= limit) break;
    }
    if (!rateLimited && result.length < limit) {
      resumePage = currentPage + 1;
      resumeProductOffset = 0;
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
    offers: result,
    rejected,
    rateLimited,
    retryAfterMs,
    retryAt: retryAfterMs == null ? null : new Date(Date.now() + retryAfterMs).toISOString(),
    resume: { page: resumePage, productOffset: resumeProductOffset },
    includeDetails,
    detailsEnriched,
    detailErrors,
    complete: false,
    note: rateLimited
      ? 'Sample stopped after Kaspi rate limiting. Retry later; no limit bypass attempted.'
      : 'Limited sample only. This is not a full catalog snapshot.',
  };
};
