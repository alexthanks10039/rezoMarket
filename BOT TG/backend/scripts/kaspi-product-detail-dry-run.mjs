import { fetchKaspiProductPageDetails } from '../src/shop/integrations/kaspi/product-page.js';

const details = await fetchKaspiProductPageDetails({
  productId: '105712676',
  sourceUrl: 'https://kaspi.kz/shop/p/portativnaja-kolonka-lenovo-k3-chernyi-105712676/',
});

console.log(JSON.stringify({
  mode: 'READ_ONLY_PRODUCT_DETAIL_DRY_RUN',
  productId: details.productId,
  title: details.title,
  brand: details.brand,
  descriptionLength: details.description.length,
  descriptionPreview: details.description.slice(0, 220),
  attributeCount: Object.keys(details.attributes).length,
  attributes: details.attributes,
  databaseWrites: 0,
}, null, 2));
