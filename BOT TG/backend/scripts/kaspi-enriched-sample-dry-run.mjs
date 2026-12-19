import { discoverKaspiMerchantOffers } from '../src/shop/integrations/kaspi/public-client.js';

const sample = await discoverKaspiMerchantOffers({ limit: 10, page: 0, includeDetails: true });
const offers = sample.offers.map((offer) => ({
  merchantId: offer.merchantId,
  merchantSku: offer.merchantSku,
  kaspiProductId: offer.kaspiProductId,
  title: offer.title,
  price: offer.price,
  imageCount: offer.image_urls.length,
  descriptionLength: offer.description.length,
  attributeCount: Object.keys(offer.attributes || {}).length,
  detailsEnriched: offer.detailsEnriched === true,
  detailSource: offer.detailSource || null,
}));
console.log(JSON.stringify({
  mode: 'READ_ONLY_REZO_10_PRODUCT_ENRICHED_DRY_RUN',
  merchantId: sample.merchantId,
  catalogTotalReportedByKaspi: sample.catalogTotal,
  pageSize: sample.pageSize,
  productsSeen: sample.productsSeen,
  offersCount: offers.length,
  detailsEnriched: sample.detailsEnriched,
  detailErrors: sample.detailErrors,
  rateLimited: sample.rateLimited,
  fields: offers,
  databaseWrites: 0,
  productionChanges: 0,
}, null, 2));
if (!offers.length) throw new Error('No REZO offers were returned');
if (offers.some((offer) => offer.merchantId !== '398005' || !offer.merchantSku)) {
  throw new Error('Seller ownership validation failed');
}
