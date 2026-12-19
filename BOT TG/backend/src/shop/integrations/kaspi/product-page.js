const PRODUCT_ID_PATTERN = /-(\d{5,})(?:\/?$)/;

const decodeHtml = (value) => String(value || '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));

const plainText = (html) => decodeHtml(String(html || '').replace(/<[^>]*>/g, ' '))
  .replace(/\s+/g, ' ')
  .trim();

const validProductUrl = (value) => {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && (url.hostname === 'kaspi.kz' || url.hostname.endsWith('.kaspi.kz'))
      && (/^\/(?:shop\/)?p\//.test(url.pathname));
  } catch {
    return false;
  }
};

const parseJsonLd = (html) => {
  const scripts = [...String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of scripts) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      const flattened = candidates.flatMap((item) => [
        item,
        ...(Array.isArray(item?.['@graph']) ? item['@graph'] : []),
      ]);
      const product = flattened.find((item) => {
        const type = item?.['@type'];
        return type === 'Product' || (Array.isArray(type) && type.includes('Product'));
      });
      if (product) return product;
    } catch {
      // Ignore unrelated or malformed JSON-LD blocks.
    }
  }
  return null;
};


const parseCategory = (html) => {
  const scripts = [...String(html).matchAll(/<script[^>]+type=["']application\\/ld\\+json["'][^>]*>([\\s\\S]*?)<\\/script>/gi)];
  for (const match of scripts) {
    try {
      const root = JSON.parse(match[1].trim());
      const nodes = [];
      const visit = (value) => {
        if (!value) return;
        if (Array.isArray(value)) return value.forEach(visit);
        if (typeof value !== 'object') return;
        nodes.push(value);
        if (value['@graph']) visit(value['@graph']);
      };
      visit(root);
      const breadcrumb = nodes.find((node) => {
        const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
        return types.includes('BreadcrumbList');
      });
      if (breadcrumb && Array.isArray(breadcrumb.itemListElement)) {
        const names = breadcrumb.itemListElement
          .slice().sort((a, b) => Number(a.position || 0) - Number(b.position || 0))
          .map((item) => plainText(item.name || item.item?.name || ''))
          .filter(Boolean);
        if (names.length > 1) return names[names.length - 1];
      }
    } catch { /* ignore malformed breadcrumb JSON-LD */ }
  }
  const crumbs = [...String(html).matchAll(/<(?:a|span)\\b[^>]*class=["'][^"']*breadcrumb[^"']*["'][^>]*>([\\s\\S]*?)<\\/(?:a|span)>/gi)]
    .map((match) => plainText(match[1])).filter(Boolean);
  return crumbs.length ? crumbs[crumbs.length - 1] : '';
};

const parseAttributes = (html) => {
  const attributes = {};
  const blocks = String(html).matchAll(/<dl\b[^>]*class=["'][^"']*\bspecifications-list__spec\b[^"']*["'][^>]*>([\s\S]*?)<\/dl>/gi);
  for (const match of blocks) {
    const block = match[1];
    const name = plainText(block.match(/class=["'][^"']*specifications-list__spec-term-text[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1]);
    const value = plainText(block.match(/class=["'][^"']*specifications-list__spec-definition[^"']*["'][^>]*>([\s\S]*?)<\/dd>/i)?.[1]);
    if (name && value) attributes[name] = value;
  }
  return attributes;
};

export const parseKaspiProductPage = ({ html, expectedProductId, sourceUrl } = {}) => {
  if (typeof html !== 'string' || !html.trim()) throw new Error('Kaspi product page HTML is empty');
  if (sourceUrl && !validProductUrl(sourceUrl)) throw new Error('Kaspi product page URL is not an allowed Kaspi product URL');

  const product = parseJsonLd(html);
  const productId = String(product?.productID || product?.id || '').trim();
  const expectedId = String(expectedProductId || '').trim();
  if (!product || !productId) throw new Error('Kaspi Product JSON-LD was not found');
  if (expectedId && productId !== expectedId) throw new Error('Kaspi product page ID mismatch');

  const description = plainText(product.description || '') || plainText(String(html).match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] || '');
  const attributes = parseAttributes(html);
  const category = parseCategory(html) || plainText(product.category || '');
  const images = [];
  const addImage = (candidate) => {
    const raw = typeof candidate === 'string' ? candidate : candidate?.url || candidate?.contentUrl || candidate?.src;
    if (!raw) return;
    try { const parsed = new URL(raw, sourceUrl || 'https://kaspi.kz'); if (parsed.protocol === 'https:') images.push(parsed.href); } catch {}
  };
  const imageCandidates = Array.isArray(product.image) ? product.image : [product.image];
  imageCandidates.forEach(addImage);
  for (const match of String(html).matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["'][^>]*>/gi)) addImage(match[1]);
  for (const match of String(html).matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0];
    const attrs = Object.fromEntries([...tag.matchAll(/([\w:-]+)=["']([^"']*)["']/g)].map((item) => [item[1].toLowerCase(), item[2]]));
    for (const key of ['src','data-src','data-original','data-lazy-src']) addImage(attrs[key]);
    for (const candidate of String(attrs.srcset || attrs['data-srcset'] || '').split(',')) addImage(candidate.trim().split(/\s+/)[0]);
  }
  const uniqueImages = [...new Set(images)];
  return {
    productId,
    title: plainText(product.name || ''),
    brand: plainText(typeof product.brand === 'string' ? product.brand : product.brand?.name || ''),
    category,
    description,
    attributes,
    images: uniqueImages,
    image: uniqueImages[0] || null,
    sourceUrl: sourceUrl || null,
    descriptionFound: Boolean(description),
    attributesFound: Object.keys(attributes).length > 0,
    imagesFound: uniqueImages.length > 0,
  };
};

export const fetchKaspiProductPageDetails = async ({ productId, sourceUrl, signal } = {}) => {
  const id = String(productId || '').trim();
  if (!/^\d{5,}$/.test(id)) throw new Error('A valid Kaspi product ID is required');
  if (!validProductUrl(sourceUrl)) throw new Error('A public Kaspi product URL is required');

  const url = new URL(sourceUrl);
  const pathId = url.pathname.match(PRODUCT_ID_PATTERN)?.[1];
  if (pathId && pathId !== id) throw new Error('Kaspi product URL ID mismatch');

  const response = await fetch(url, {
    headers: {
      accept: 'text/html,application/xhtml+xml',
      'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
      'user-agent': 'Mozilla/5.0 (compatible; REZO-Market-ReadOnly-Importer/1.0)',
    },
    signal: signal || AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const error = new Error('Kaspi product page returned HTTP ' + response.status);
    error.status = response.status;
    if (response.status === 429) {
      error.rateLimited = true;
      error.retryAfter = response.headers.get('retry-after');
    }
    throw error;
  }
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) throw new Error('Kaspi product page returned an unexpected content type');

  const html = await response.text();
  if (html.length < 1000 || /<title[^>]*>\s*(?:captcha|access denied|доступ ограничен)/i.test(html)) {
    throw new Error('Kaspi product page returned an access challenge; stopping without bypass');
  }
  return parseKaspiProductPage({ html, expectedProductId: id, sourceUrl: url.href });
};
