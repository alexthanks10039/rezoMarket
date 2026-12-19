import { REZO_KASPI_STORE, REZO_MARKET_PRODUCTS } from './rezo-market-products.js';

const escape = (value) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const money = (value) => `${Number(value).toLocaleString('ru-RU')} ₸`;
const safeExternalUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : REZO_KASPI_STORE;
  } catch {
    return REZO_KASPI_STORE;
  }
};

const art = {
  bottle: `<svg viewBox="0 0 240 220" role="img" aria-label="Иллюстрация флакона"><defs><linearGradient id="bottleBody" x1="0" x2="1"><stop stop-color="#6b183f"/><stop offset=".55" stop-color="#b44b79"/><stop offset="1" stop-color="#48152f"/></linearGradient></defs><ellipse cx="120" cy="194" rx="66" ry="10" fill="#172554" opacity=".1"/><rect x="99" y="23" width="42" height="24" rx="5" fill="#c8a66b"/><path d="M91 43h58l8 20v105q0 13-13 13H96q-13 0-13-13V63z" fill="url(#bottleBody)" stroke="#fff" stroke-opacity=".45" stroke-width="2"/><path d="M94 82h52v64H94z" fill="#f1dfc5"/><text x="120" y="112" text-anchor="middle" font-size="9" font-weight="700" fill="#54203b">TESORI</text><text x="120" y="124" text-anchor="middle" font-size="7" fill="#54203b">D’ORIENTE</text><text x="120" y="137" text-anchor="middle" font-size="6" fill="#9d345f">PERSIAN DREAM</text></svg>`,
  tube: `<svg viewBox="0 0 240 220" role="img" aria-label="Иллюстрация тюбика крема"><defs><linearGradient id="tubeBody" x1="0" x2="1"><stop stop-color="#d8c6a1"/><stop offset=".5" stop-color="#f4ead5"/><stop offset="1" stop-color="#b99768"/></linearGradient></defs><ellipse cx="120" cy="194" rx="58" ry="9" fill="#172554" opacity=".1"/><path d="M83 37q37-16 74 0l-8 125q-29 15-58 0z" fill="url(#tubeBody)" stroke="#fff" stroke-width="2"/><rect x="105" y="161" width="30" height="22" rx="5" fill="#8b6b48"/><path d="M91 75h58v62H91z" fill="#f9f4e9"/><text x="120" y="94" text-anchor="middle" font-size="8" font-weight="700" fill="#80613f">TESORI</text><text x="120" y="107" text-anchor="middle" font-size="7" fill="#80613f">D’ORIENTE</text><text x="120" y="121" text-anchor="middle" font-size="8" fill="#8b5d35">AYURVEDA</text></svg>`,
  stand: `<svg viewBox="0 0 240 220" role="img" aria-label="Иллюстрация подставки для растений"><ellipse cx="120" cy="196" rx="70" ry="9" fill="#172554" opacity=".1"/><g stroke="#e9eef7" stroke-width="6" stroke-linecap="round" fill="none"><path d="M83 184 96 37M157 184 144 37M96 48h48M91 79h58M88 111h64M85 145h70M83 180h74"/><path d="M96 48H78M144 48h18M91 79H72M149 79h19M88 111H69M152 111h19M85 145H66M155 145h19"/></g><g fill="#6b9a78"><path d="M69 73q-20-26 1-33 19 12-1 33M169 103q19-28 31-10-3 20-31 10M63 135q-20-24-1-33 17 14 1 33M179 166q18-22 28-5-7 18-28 5"/></g><g fill="#b77a56"><path d="M62 72h24l-3 15H65zM157 101h26l-3 15h-20zM56 134h25l-3 15H59zM172 164h26l-3 15h-20z"/></g></svg>`,
  skirt: `<svg viewBox="0 0 240 220" role="img" aria-label="Иллюстрация юбки"><ellipse cx="120" cy="194" rx="67" ry="9" fill="#172554" opacity=".1"/><path d="M91 35h58l-5 25 36 111q-60 28-120 0L96 60z" fill="#202331" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><path d="M96 60h48M92 73q28 8 56 0M82 165q38 12 76 0" stroke="#8c91a2" stroke-opacity=".5" stroke-width="2" fill="none"/></svg>`
};

const card = (product) => {
  const node = document.createElement('article');
  const primaryUrl = safeExternalUrl(product.marketplaces?.[0]?.url || product.url || REZO_KASPI_STORE);
  node.className = `market-product-card glass-card art-${escape(product.art)}`;
  node.tabIndex = 0;
  node.setAttribute('role','link');
  node.setAttribute('aria-label', `Открыть ${product.title} на Kaspi`);
  node.innerHTML = `<div class="market-product-art">${art[product.art] || art.bottle}<span class="market-source">Kaspi.kz</span></div><div class="market-product-info"><div class="market-product-top"><span class="market-category">${escape(product.category)}</span><span class="market-sku">ID ${escape(product.sku)}</span></div><h3>${escape(product.title)}</h3><p class="market-subtitle">${escape(product.subtitle)}</p><p class="market-description">${escape(product.description)}</p><div class="market-product-bottom"><div><strong>${money(product.price)}</strong><small>Цена в каталоге REZO MARKET</small></div><span class="market-arrow" aria-hidden="true">↗</span></div><a class="button button-primary market-buy" href="${primaryUrl}" target="_blank" rel="noopener noreferrer">Открыть товар на Kaspi <span>↗</span></a></div>`;
  node.addEventListener('click', (event) => { if (event.target.closest('a')) return; window.open(primaryUrl, '_blank', 'noopener,noreferrer'); });
  node.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); window.open(primaryUrl, '_blank', 'noopener,noreferrer'); } });
  return node;
};

export const renderMarketplaceSection = ({ catalog = false, search = '' } = {}) => {
  const section = document.createElement('section');
  section.className = 'section marketplace-section';
  const categories = [...new Set(REZO_MARKET_PRODUCTS.map((p) => p.category))];
  section.innerHTML = `<div class="section-heading marketplace-heading"><span class="kicker">REZO MARKET · Kaspi витрина</span><h2>${catalog ? 'Каталог товаров' : 'Выбирайте. Покупайте на Kaspi.'}</h2><p>Поиск по названию, категории и артикулу. Оформление заказа происходит на Kaspi.kz.</p></div>
    ${catalog ? `<div class="market-catalog-toolbar"><label class="market-search"><span>⌕</span><input type="search" data-market-search placeholder="Найти товар по названию или артикулу" aria-label="Поиск товаров"></label><label class="market-sort"><span>Сортировка</span><select data-market-sort aria-label="Сортировка товаров"><option value="default">По умолчанию</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option><option value="title">По названию</option></select></label></div><div class="market-category-filters" aria-label="Фильтр по категориям"><button class="market-filter-chip is-active" type="button" data-category="all">Все категории</button>${categories.map(c => `<button class="market-filter-chip" type="button" data-category="${escape(c)}">${escape(c)}</button>`).join('')}</div><div class="market-results-line"><span data-market-count></span><span>Цены и наличие уточняйте на Kaspi</span></div>` : ''}<div class="market-product-grid" data-market-grid></div><div class="marketplace-footer glass-card"><div><strong>Полный ассортимент продавца</strong><p>Откройте страницу REZO MARKET на Kaspi, чтобы посмотреть все опубликованные товары.</p></div><a class="button button-secondary" href="${REZO_KASPI_STORE}" target="_blank" rel="noopener noreferrer">Весь магазин на Kaspi ↗</a></div><p class="market-disclaimer">В каталоге сайта отображаются подключённые товары. Kaspi — источник оформления заказа; актуальные цена, наличие, характеристики и доставка подтверждаются на странице товара.</p>`;
  const input = section.querySelector('[data-market-search]');
  if (input) input.value = search;
  const grid = section.querySelector('[data-market-grid]');
  const count = section.querySelector('[data-market-count]');
  const sort = section.querySelector('[data-market-sort]');
  let activeCategory = 'all';
  const render = () => {
    const term = (input?.value || search).trim().toLocaleLowerCase('ru');
    let products = REZO_MARKET_PRODUCTS.filter(p => {
      const matchesTerm = !term || [p.title,p.subtitle,p.category,p.sku,p.description].some(v => String(v).toLocaleLowerCase('ru').includes(term));
      return matchesTerm && (activeCategory === 'all' || p.category === activeCategory);
    });
    if (sort?.value === 'price-asc') products.sort((a,b) => a.price-b.price);
    if (sort?.value === 'price-desc') products.sort((a,b) => b.price-a.price);
    if (sort?.value === 'title') products.sort((a,b) => a.title.localeCompare(b.title,'ru'));
    grid.innerHTML = '';
    if (products.length) products.forEach(p => grid.appendChild(card(p)));
    else grid.innerHTML = '<div class="market-empty glass-card">Ничего не найдено. Измените запрос или выберите другую категорию.</div>';
    if (count) count.textContent = `Найдено: ${products.length} из ${REZO_MARKET_PRODUCTS.length}`;
  };
  input?.addEventListener('input', render);
  sort?.addEventListener('change', render);
  section.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => {
    activeCategory = button.dataset.category;
    section.querySelectorAll('[data-category]').forEach(item => item.classList.toggle('is-active', item === button));
    render();
  }));
  render();
  return section;
};
