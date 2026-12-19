import { discoverKaspiMerchantOffers } from '../src/shop/integrations/kaspi/public-client.js';

const limit = 10;
const result = await discoverKaspiMerchantOffers({ limit, page: 0 });
const sample = result.offers.slice(0, limit);
const fields = ['merchantSku', 'kaspiProductId', 'title', 'brand', 'description', 'source_category', 'price', 'image_urls', 'attributes', 'source_url'];
const coverage = Object.fromEntries(fields.map((field) => [
  field,
  sample.filter((item) => {
    const value = item[field];
    return Array.isArray(value) ? value.length > 0 : value && (typeof value !== 'object' || Object.keys(value).length > 0);
  }).length,
]));

const report = {
  mode: 'READ_ONLY_DRY_RUN',
  merchantId: result.merchantId,
  cityId: result.cityId,
  requestedSample: limit,
  parsedOffers: sample.length,
  catalogTotalReportedByKaspi: result.catalogTotal,
  pageSize: result.pageSize,
  pagesFetched: result.pagesFetched,
  productsSeen: result.productsSeen,
  rejectedCount: result.rejected.length,
  rateLimited: result.rateLimited,
  completeCatalog: false,
  databaseWrites: 0,
  productionChanges: 0,
  fieldCoverage: coverage,
  sample: sample.map((item) => ({
    merchantSku: item.merchantSku,
    kaspiProductId: item.kaspiProductId,
    title: item.title,
    brand: item.brand,
    descriptionLength: item.description.length,
    category: item.source_category,
    price: item.price,
    imageCount: item.image_urls.length,
    attributeCount: Object.keys(item.attributes).length,
    sourceUrl: item.source_url,
    merchantId: item.merchantId,
    ownershipVerified: item.ownershipVerified,
  })),
  rejectedSample: result.rejected.slice(0, 10),
  note: result.note,
};

console.log('KASPI_PARSER_DRY_RUN_REPORT');
console.log(JSON.stringify(report, null, 2));
if (sample.length === 0) {
  throw new Error('Dry run returned zero verified REZO MARKET offers');
}
if (sample.some((item) => item.merchantId !== '398005' || item.ownershipVerified !== true || !item.merchantSku)) {
  throw new Error('Dry run contains an offer without verified REZO seller ownership and merchantSku');
}
