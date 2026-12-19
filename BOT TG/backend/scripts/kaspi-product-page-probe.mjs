const PRODUCT_URL = 'https://kaspi.kz/shop/p/portativnaja-kolonka-lenovo-k3-chernyi-105712676/';

const response = await fetch(PRODUCT_URL, {
  headers: {
    accept: 'text/html,application/xhtml+xml',
    'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
    'user-agent': 'Mozilla/5.0 (compatible; REZO-Market-ReadOnly-Probe/1.0)',
  },
  signal: AbortSignal.timeout(20000),
});

const html = await response.text();
const title = html.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1]?.replace(/<[^>]+>/g, '').trim() || null;
const metaDescription = html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']*)["']/i)?.[1] || null;
const jsonLd = [...html.matchAll(/<script[^>]+type=["']application\\/ld\\+json["'][^>]*>([\\s\\S]*?)<\\/script>/gi)]
  .map((match) => match[1].slice(0, 5000));
const patterns = ['description', 'characteristics', 'specifications', 'attributes', 'productDescription', 'productProperties'];
const matches = {};
for (const pattern of patterns) {
  const indexes = [];
  const regex = new RegExp(pattern, 'ig');
  let match;
  while ((match = regex.exec(html)) && indexes.length < 5) indexes.push(match.index);
  matches[pattern] = indexes.map((index) => html.slice(Math.max(0, index - 180), Math.min(html.length, index + 500)).replace(/\\s+/g, ' '));
}

const report = {
  mode: 'READ_ONLY_SINGLE_PRODUCT_PAGE_PROBE',
  url: PRODUCT_URL,
  status: response.status,
  contentType: response.headers.get('content-type'),
  htmlBytes: Buffer.byteLength(html),
  title,
  metaDescription,
  jsonLdCount: jsonLd.length,
  jsonLd,
  matches,
  containsCaptchaOrAccessDenied: /captcha|access denied|доступ ограничен/i.test(html),
  databaseWrites: 0,
};
console.log('KASPI_PRODUCT_PAGE_PROBE');
console.log(JSON.stringify(report, null, 2));
if (!response.ok) throw new Error(`Kaspi product page returned HTTP ${response.status}`);
if (report.containsCaptchaOrAccessDenied) throw new Error('Kaspi returned an access challenge; stopping without bypass');
