/**
 * REZO MARKET Kaspi public-catalog adapter.
 *
 * This module deliberately contains no guessed/private Kaspi endpoint.
 * A transport implementing fetchPage() must be supplied after its source
 * and terms have been verified. Every emitted offer is bound to the
 * configured merchantId; product-level data is never treated as ownership.
 */

const text = (value) => value == null ? '' : String(value).trim();

const first = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');

const asArray = (value) => Array.isArray(value) ? value : [];

const merchantIdOf = (offer) => text(first(
  offer?.merchantId,
  offer?.merchant_id,
  offer?.merchant?.id,
  offer?.sellerId,
  offer?.seller_id,
));

const normalizeOffer = (offer, product, merchantId) => {
  const actualMerchantId = merchantIdOf(offer);
  if (!actualMerchantId || actualMerchantId !== merchantId) return null;

  const productId = text(first(product?.id, product?.productId, product?.product_id, offer?.productId, offer?.product_id));
  // Only accept explicitly seller-scoped SKU fields. Generic sku/code can be a Kaspi product/config code.
  const merchantSku = text(first(offer?.merchantSku, offer?.merchant_sku));
  const title = text(first(product?.title, product?.name, offer?.title, offer?.name));
  const images = asArray(first(product?.images, product?.imageUrls, product?.image_urls))
    .map((image) => typeof image === 'string' ? image : first(image?.url, image?.src))
    .filter((url) => typeof url === 'string' && /^https:\/\//i.test(url));

  return {
    source: 'kaspi',
    merchantId: actualMerchantId,
    ownershipVerified: true,
    merchantSku: merchantSku || null,
    kaspiProductId: productId || null,
    configSku: text(first(product?.configSku, product?.config_sku)) || null,
    title,
    brand: text(first(product?.brand, product?.manufacturer)) || null,
    description: text(first(product?.description, product?.details)) || null,
    category: text(first(product?.category?.title, product?.category, product?.categoryTitle)) || null,
    price: first(offer?.price, offer?.salePrice, offer?.sale_price) ?? null,
    currency: text(first(offer?.currency, product?.currency, 'KZT')),
    availability: first(offer?.availability, offer?.available, offer?.stockStatus) ?? null,
    images: [...new Set(images)],
    attributes: first(product?.specifications, product?.attributes, product?.characteristics) ?? [],
    sourceUrl: text(first(product?.url, product?.link, offer?.url)) || null,
    rawProduct: product,
    rawOffer: offer,
  };
};

const extractProducts = (payload) => {
  if (Array.isArray(payload)) return payload;
  return asArray(first(payload?.items, payload?.products, payload?.results, payload?.data?.items, payload?.data?.products));
};

const offersForProduct = (product) => {
  const offers = first(product?.offers, product?.merchantOffers, product?.merchant_offers, product?.sellers);
  return asArray(offers);
};

/**
 * Fetch every page using a caller-provided, documented/approved transport.
 * fetchPage({ cursor, page, merchantId, signal }) must return
 * { items, nextCursor, hasMore }. A page limit is mandatory as a safety guard.
 */
export const discoverMerchantCatalog = async ({
  merchantId,
  fetchPage,
  pageSize = 100,
  maxPages = 500,
  signal,
  onPage,
} = {}) => {
  const normalizedMerchantId = text(merchantId);
  if (!normalizedMerchantId) throw new Error('KASPI_MERCHANT_ID is required');
  if (typeof fetchPage !== 'function') throw new Error('A verified fetchPage transport is required');
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 5000) throw new Error('maxPages must be between 1 and 5000');

  const results = new Map();
  const seenCursors = new Set();
  let cursor = null;
  let page = 0;
  let hasMore = true;

  while (hasMore && page < maxPages) {
    if (signal?.aborted) throw new Error('Kaspi catalog discovery aborted');
    page += 1;
    const response = await fetchPage({ cursor, page, pageSize, merchantId: normalizedMerchantId, signal });
    const products = extractProducts(response);
    let matchedOffers = 0;

    for (const product of products) {
      for (const offer of offersForProduct(product)) {
        const normalized = normalizeOffer(offer, product, normalizedMerchantId);
        if (!normalized) continue;
        matchedOffers += 1;
        // Do not collapse separate seller offers by shared Kaspi product ID.
        const identity = normalized.merchantSku
          ? `${normalized.merchantId}:sku:${normalized.merchantSku}`
          : normalized.kaspiProductId
            ? `${normalized.merchantId}:product:${normalized.kaspiProductId}`
            : null;
        if (!identity) continue;
        results.set(identity, normalized);
      }
    }

    if (typeof onPage === 'function') {
      await onPage({ page, receivedProducts: products.length, matchedOffers, totalOffers: results.size });
    }

    const nextCursor = response?.nextCursor ?? response?.next_cursor ?? null;
    hasMore = Boolean(response?.hasMore ?? response?.has_more ?? (nextCursor != null));
    if (hasMore) {
      const cursorKey = text(nextCursor);
      if (!cursorKey || seenCursors.has(cursorKey)) {
        throw new Error('Pagination cursor is missing or repeated; refusing incomplete catalog snapshot');
      }
      seenCursors.add(cursorKey);
      cursor = nextCursor;
    }
  }

  if (hasMore) throw new Error(`Catalog pagination exceeded maxPages=${maxPages}; snapshot is incomplete`);
  return {
    merchantId: normalizedMerchantId,
    complete: true,
    pagesFetched: page,
    offerCount: results.size,
    offers: [...results.values()],
  };
};

export const assertCompleteMerchantSnapshot = (snapshot, expectedMerchantId) => {
  if (!snapshot || snapshot.complete !== true) throw new Error('Kaspi snapshot is not complete');
  if (text(snapshot.merchantId) !== text(expectedMerchantId)) throw new Error('Kaspi snapshot merchant mismatch');
  if (!Array.isArray(snapshot.offers)) throw new Error('Kaspi snapshot offers are missing');
  for (const offer of snapshot.offers) {
    if (text(offer.merchantId) !== text(expectedMerchantId)) throw new Error('Foreign merchant offer detected');
    if (!offer.merchantSku && !offer.kaspiProductId) throw new Error('Offer has no stable identity');
  }
  return true;
};


/**
 * Final safety gate before a REZO offer can enter the import preview.
 * Product-level IDs/configuration SKUs are not substitutes for seller SKU.
 */
export const assertImportableMerchantSnapshot = (snapshot, expectedMerchantId) => {
  assertCompleteMerchantSnapshot(snapshot, expectedMerchantId);
  for (const [index, offer] of snapshot.offers.entries()) {
    if (offer.ownershipVerified !== true || text(offer.merchantId) !== text(expectedMerchantId)) {
      throw new Error(`Offer ${index + 1} has no verified REZO merchant ownership`);
    }
    if (!text(offer.merchantSku)) {
      throw new Error(`Offer ${index + 1} has no verified merchantSku; import is blocked`);
    }
  }
  return true;
};
