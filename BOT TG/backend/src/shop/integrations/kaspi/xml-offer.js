const decodeXml = (value) => String(value || '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));

const tagValue = (xml, tag) => {
  const match = String(xml).match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, '').trim()) : '';
};

export const parseKaspiXmlOffer = (xml) => {
  if (typeof xml !== 'string' || !/<offer\\b/i.test(xml)) throw new Error('A single offer row from ACTIVE.xml is required');
  const sku = xml.match(/<offer\\b[^>]*\\bsku=["']([^"']+)["']/i)?.[1]?.trim() || '';
  const title = tagValue(xml, 'model');
  const brand = tagValue(xml, 'brand');
  const cityPrice = xml.match(/<cityprice\\b[^>]*\\bcityId=["']750000000["'][^>]*>([\\d.,]+)<\\/cityprice>/i)?.[1]
    || xml.match(/<cityprice\\b[^>]*>([\\d.,]+)<\\/cityprice>/i)?.[1] || '';
  const price = Number(String(cityPrice).replace(',', '.'));
  const stockRaw = xml.match(/<availability\\b[^>]*\\bstockCount=["']([\\d.]+)["']/i)?.[1];
  const stockQuantity = stockRaw == null ? null : Number(stockRaw);
  if (!sku || !title || !Number.isFinite(price) || price <= 0) throw new Error('ACTIVE.xml offer is missing SKU, title or Almaty price');
  if (stockQuantity !== null && (!Number.isInteger(stockQuantity) || stockQuantity < 0)) throw new Error('ACTIVE.xml stockCount is invalid');
  return { sku, title, brand, price, stockQuantity };
};
