import { discoverKaspiMerchantOffers } from '../src/shop/integrations/kaspi/public-client.js';

const result = await discoverKaspiMerchantOffers({ limit: 10 });
console.log('LIVE_REZO_PREVIEW_SAMPLE', JSON.stringify({
  merchantId: result.merchantId,
  catalogTotal: result.catalogTotal,
  pageSize: result.pageSize,
  pagesFetched: result.pagesFetched,
  productsSeen: result.productsSeen,
  verifiedOfferCount: result.offers.length,
  offers: result.offers.map((item) => ({
    kaspiProductId: item.kaspiProductId,
    merchantSku: item.merchantSku,
    merchantId: item.merchantId,
    title: item.title,
    brand: item.brand,
    category: item.source_category,
    price: item.price,
    currency: item.currency,
    images: item.image_urls,
    sourceUrl: item.source_url,
    stock: item.rawProduct?.stock ?? null,
  })),
  rejected: result.rejected,
  completeCatalog: result.complete,
}, null, 2));

if (result.offers.length !== 10) {
  console.error(`Expected 10 verified REZO offers, received ${result.offers.length}`);
  process.exitCode = 1;
}
