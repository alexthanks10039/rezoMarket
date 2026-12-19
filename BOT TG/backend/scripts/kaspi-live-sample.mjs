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

if (result.offers.length < 1) {
  console.error('Expected at least one verified REZO offer in the bounded public sample');
  process.exitCode = 1;
} else if (result.offers.some((item) => item.merchantId !== '398005' || !item.merchantSku)) {
  console.error('Sample contains an offer without exact REZO merchant ownership or seller SKU');
  process.exitCode = 1;
} else {
  console.log(`Read-only probe passed: ${result.offers.length} exact REZO offers verified in this bounded sample`);
}
