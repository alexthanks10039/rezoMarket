import * as api from './api.js';
import * as cartStore from './cart-store.js';
import { renderMarketplaceSection } from './marketplace-view.js';
import { REZO_KASPI_STORE } from './rezo-market-products.js';

const appRoot = document.querySelector('#app');
let routeDefinitions;

const state = {
  categories: [],
  currentCart: null,
};

const createElement = (html) => {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
};

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const formatMessageText = (value) => escapeHtml(value).replace(/\n/g, '<br>');

const formatPrice = (value) => {
  const number = Number(value || 0);
  return `${number.toLocaleString('ru-RU')} ₸`;
};

const formatItemsCount = (count) => {
  const value = Number(count || 0);
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return `${value} товар`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${value} товара`;
  return `${value} товаров`;
};

const makePlaceholderImage = (label = 'Фото нет', width = 520, height = 360) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#eef2fb"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#667085" font-family="Inter, sans-serif" font-size="24">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const isExternalPlaceholder = (url) => {
  if (typeof url !== 'string') {
    return false;
  }

  return /(placeholder\.com|via\.placeholder\.com|placehold\.it)/i.test(url);
};

const getImageUrl = (url, label, width = 520, height = 360) => {
  if (!url || isExternalPlaceholder(url)) {
    return makePlaceholderImage(label, width, height);
  }

  return url;
};

const getTextValue = (value) => String(value || '').trim();

const addAnalytics = async (payload) => {
  try {
    await api.sendAnalyticsEvent(payload);
  } catch (error) {
    console.warn('[analytics.error]', error.message);
  }
};

const setPageTitle = (title) => {
  if (title) {
    document.title = title;
  }
};

const syncViewportWidth = () => {
  document.documentElement.style.setProperty('--viewport-width', `${document.documentElement.clientWidth}px`);
};

const getCurrentPath = () => {
  if (window.location.hash.startsWith('#/')) {
    const hash = window.location.hash.slice(1);
    return hash.split('?')[0] || '/';
  }
  const pathname = window.location.pathname || '/';
  if (pathname.endsWith('index.html')) {
    return '/';
  }
  return pathname;
};

const getQueryParams = () => {
  const source = window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : window.location.search;
  const queryString = source.includes('?') ? source.split('?')[1] : '';
  const params = new URLSearchParams(queryString);
  const result = {};
  params.forEach((value, key) => {
    result[key] = value;
  });
  return result;
};

const buildUrl = (path, params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && String(value).trim() !== '') {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  const route = path.startsWith('#') ? path : `#${path}`;
  return `${route}${query ? `?${query}` : ''}`;
};

const getRouteHref = (path) => (path.startsWith('#') ? path : `#${path}`);

const getAdminBackdrop = () => document.querySelector('[data-admin-backdrop]');
const setAdminModalOpen = (isOpen) => {
  const backdrop = getAdminBackdrop();
  if (!backdrop) return;
  backdrop.classList.toggle('open', isOpen);
  if (isOpen) {
    const closeButton = backdrop.querySelector('.admin-close');
    closeButton?.focus();
  }
};

const updateCartBadge = () => {
  const count = state.currentCart?.itemCount || 0;
  document.querySelectorAll('[data-cart-count]').forEach((badge) => {
    badge.textContent = count > 0 ? String(count) : '';
  });
};

const setAppContent = (content) => {
  const container = document.querySelector('[data-app-content]');
  if (container) {
    container.innerHTML = '';
    container.appendChild(content);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
};

const renderShell = () => {
  appRoot.innerHTML = `
    <header class="app-header">
      <div class="app-header-inner" data-app-header></div>
    </header>
    <div class="app-frame">
      <main class="app-main" data-app-content></main>
      <footer class="app-footer"></footer>
      <nav class="mobile-nav" data-mobile-nav></nav>
    </div>
    <button class="admin-launcher" type="button" aria-label="Открыть админ-панель">⚙</button>
    <div class="admin-backdrop" data-admin-backdrop>
      <div class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
        <div class="admin-modal-header">
          <h2 id="admin-modal-title">Админ-панель</h2>
          <button class="admin-close" type="button" aria-label="Закрыть админ-панель">×</button>
        </div>
        <div class="admin-modal-body" data-admin-modal-body></div>
      </div>
    </div>
  `;

  renderHeader();
  renderFooter();
  renderMobileNav();

  const adminButton = document.querySelector('.admin-launcher');
  if (adminButton) {
    adminButton.addEventListener('click', () => navigate('/admin'));
  }

  const backdrop = getAdminBackdrop();
  if (backdrop) {
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        if (window.location.hash === '#/admin') {
          window.history.back();
        } else {
          setAdminModalOpen(false);
        }
      }
    });
  }

  const closeButton = document.querySelector('.admin-close');
  if (closeButton) {
    closeButton.addEventListener('click', () => {
      if (window.location.hash === '#/admin') {
        window.history.back();
      } else {
        setAdminModalOpen(false);
      }
    });
  }
};

const createNavItem = (href, label, icon, active = false) => {
  const badge = href === '/cart' ? '<span class="cart-count-badge" data-cart-count></span>' : '';

  return `<a class="nav-link ${active ? 'active' : ''}" data-link href="${getRouteHref(href)}">
      <span class="nav-icon">${icon}${badge}</span>
      <span>${label}</span>
    </a>`;
};

const renderHeader = () => {
  const header=document.querySelector('[data-app-header]');
  if(!header)return;
  const path=getCurrentPath();
  const navLinks=[{href:'/',label:'Главная',icon:'⌂'},{href:'/catalog',label:'Каталог',icon:'▦'},{href:'/contacts',label:'О магазине',icon:'✦'}];
  header.innerHTML=`<div class="header-start"><a class="brand" data-link href="${getRouteHref('/')}"><span class="brand-mark"></span><span class="brand-title">REZO MARKET</span></a><div class="brand-subtitle">Товары для дома, ухода и жизни</div></div><div class="header-center"><nav class="desktop-menu">${navLinks.map(item=>createNavItem(item.href,item.label,item.icon,path===item.href)).join('')}</nav></div><div class="header-actions"><a class="button button-primary" data-link href="${getRouteHref('/catalog')}">Каталог</a><a class="button button-secondary" href="${REZO_KASPI_STORE}" target="_blank" rel="noopener noreferrer">Kaspi ↗</a></div>`;
};

const renderFooter = () => {
  const footer=document.querySelector('.app-footer');
  if(!footer)return;
  footer.innerHTML=`<div class="footer-inner"><div class="footer-grid"><section class="footer-brand-block"><div class="footer-brand-row"><span class="footer-brand-mark"></span><div><div class="footer-brand">REZO MARKET</div><p class="footer-tagline">Товары для дома, ухода и повседневной жизни</p></div></div><p class="footer-text">Онлайн-витрина ассортимента REZO MARKET с переходом к оформлению заказа на торговых площадках.</p><div class="footer-badges"><span>Kaspi.kz</span><span>Онлайн-витрина</span></div></section><section class="footer-panel"><h3>Магазин</h3><a href="${REZO_KASPI_STORE}" target="_blank" rel="noopener noreferrer">REZO MARKET на Kaspi ↗</a><p class="footer-note">Заказ, оплата и доставка — на странице товара Kaspi.</p></section><section class="footer-panel"><h3>Разделы</h3><a data-link href="${getRouteHref('/catalog')}">Каталог товаров</a><a data-link href="${getRouteHref('/contacts')}">О магазине</a></section><section class="footer-panel"><h3>Покупка</h3><p class="footer-note">Проверьте актуальную цену, наличие и характеристики на торговой площадке перед оформлением.</p></section><section class="footer-cta"><h3>Весь ассортимент</h3><p>Откройте страницу продавца REZO MARKET.</p><a class="button button-primary" href="${REZO_KASPI_STORE}" target="_blank" rel="noopener noreferrer">Перейти на Kaspi ↗</a></section></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} REZO MARKET</span><span>Витрина товаров · Kaspi.kz</span></div></div>`;
};

const renderMobileNav = () => {
  const nav=document.querySelector('[data-mobile-nav]');
  if(!nav)return;
  nav.innerHTML=`<a class="mobile-nav-item" data-link href="${getRouteHref('/')}"><span>⌂</span><span>Главная</span></a><a class="mobile-nav-item" data-link href="${getRouteHref('/catalog')}"><span>▦</span><span>Каталог</span></a><a class="mobile-nav-item" data-link href="${getRouteHref('/contacts')}"><span>✦</span><span>О магазине</span></a><a class="mobile-nav-item" href="${REZO_KASPI_STORE}" target="_blank" rel="noopener noreferrer"><span>↗</span><span>Kaspi</span></a>`;
};

const renderLoading = (message = 'Загрузка...') => {
  const element = document.createElement('div');
  element.className = 'page-panel loading-panel';
  element.innerHTML = `
    <div class="loading-dot-grid">
      <span></span><span></span><span></span>
    </div>
    <p>${message}</p>
  `;
  return element;
};

const renderEmptyState = (title, description, actionLabel, actionHref) => {
  const element = document.createElement('div');
  element.className = 'empty-state';
  element.innerHTML = `
    <div class="empty-state-card">
      <p class="eyebrow">${title}</p>
      <h2>${description}</h2>
      ${actionLabel ? `<a data-link href="${getRouteHref(actionHref || '/')}" class="button button-primary">${actionLabel}</a>` : ''}
    </div>
  `;
  return element;
};

const renderHero = () => {
  const categoriesHtml = state.categories.slice(0, 5).map((category) => `<a class="chip" data-link href="${getRouteHref(`/catalog/${category.slug}`)}">${category.title}</a>`).join('');

  const hero = document.createElement('section');
  hero.className = 'hero-section';
  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">Алматы</p>
      <h1>Запчасти и сальники для техники в Алматы</h1>
      <p class="hero-text">Найдем нужную деталь по артикулу, размеру, модели техники или фото.</p>
      <form class="search-row" data-home-search>
        <input name="q" type="search" placeholder="Введите артикул, размер 35x62x10 или модель техники" autocomplete="off" />
        <button class="button button-primary" type="submit">Найти деталь</button>
      </form>
      <div class="hero-actions">
        <a class="button button-secondary" data-link href="${getRouteHref('/selection')}">Подобрать с менеджером</a>
        <a class="button button-ghost" href="https://wa.me/77001234567" target="_blank">Написать в WhatsApp</a>
      </div>
    </div>
    <div class="hero-panel">
      <div class="hero-stat-grid">
        <div class="hero-stat">
          <strong>12 000+</strong>
          <span>деталей и расходников</span>
        </div>
        <div class="hero-stat">
          <strong>WhatsApp и Telegram</strong>
          <span>быстрая связь</span>
        </div>
        <div class="hero-stat hero-stat-cta">
          <strong>В каталог</strong>
          <p>Переходите в каталог и выбирайте нужные запчасти за несколько кликов.</p>
          <a class="button button-primary" data-link href="${getRouteHref('/catalog')}">В каталог</a>
        </div>
      </div>
    </div>
  `;

  hero.querySelector('[data-home-search]').addEventListener('submit', (event) => {
    event.preventDefault();
    const query = event.target.q.value.trim();
    if (query) {
      navigate(buildUrl('/search', { q: query }));
    }
  });

  return hero;
};

const renderCategoryChips = () => {
  const categoriesHtml = state.categories.slice(0, 5).map((category) => `<a class="chip" data-link href="${getRouteHref(`/catalog/${category.slug}`)}">${category.title}</a>`).join('');
  const section = document.createElement('section');
  section.className = 'section section-chip-band';
  section.innerHTML = `
    <div class="hero-chips">${categoriesHtml}</div>
  `;
  return section;
};

const renderFeatureCards = () => {
  const element = document.createElement('section');
  element.className = 'section';
  element.innerHTML = `
    <div class="section-heading">
      <span class="kicker">Почему выбирают нас</span>
      <h2>Быстро, надежно, по размеру и модели техники</h2>
    </div>
    <div class="grid grid-3">
      <article class="feature-card">
        <h3>Поиск по артикулу и размеру</h3>
        <p>Вводите артикул или габарит детали — мы сразу покажем подходящие варианты.</p>
      </article>
      <article class="feature-card">
        <h3>Подбор без онлайн-оплаты</h3>
        <p>Оставьте заказ, менеджер подтвердит цену и наличие перед оплатой.</p>
      </article>
      <article class="feature-card">
        <h3>Найдем аналог</h3>
        <p>Если нужной детали нет, предложим доступный аналог и замену.</p>
      </article>
    </div>
  `;
  return element;
};

const renderCategoryGrid = () => {
  const element = document.createElement('section');
  element.className = 'section';
  element.innerHTML = `
    <div class="section-heading">
      <span class="kicker">Категории</span>
      <h2>Основные разделы магазина</h2>
    </div>
    <div class="grid grid-4" data-category-grid></div>
  `;

  const grid = element.querySelector('[data-category-grid]');
  state.categories.forEach((category) => {
    const card = document.createElement('a');
    card.className = 'category-card';
    card.setAttribute('data-link', '');
    card.href = `/catalog/${category.slug}`;
    card.innerHTML = `
      <div class="category-card-image"></div>
      <div class="category-card-body">
        <h3>${category.title}</h3>
        <p>${category.description}</p>
      </div>
    `;
    grid.appendChild(card);
  });

  return element;
};

const renderProductCard = (product) => {
  const card = document.createElement('article');
  card.className = 'product-card';
  card.innerHTML = `
    <a class="product-card-link" data-link href="${getRouteHref(`/product/${product.slug}`)}"></a>
    <div class="product-card-image" style="background-image:url('${getImageUrl(product.images?.[0], 'Фото нет', 520, 360)}')"></div>
    <div class="product-card-body">
      <span class="badge ${product.inStock ? 'badge-success' : 'badge-soft'}">${product.inStock ? 'В наличии' : 'Под заказ'}</span>
      <h3>${product.title}</h3>
      <p class="product-meta">${product.sku} · ${product.size || product.applianceType || 'универсально'}</p>
      <div class="product-price">
        <strong>${formatPrice(product.price)}</strong>
        ${product.oldPrice ? `<span class="old-price">${formatPrice(product.oldPrice)}</span>` : ''}
      </div>
      <div class="product-actions">
        <button class="button button-sm button-primary" data-action="add-to-cart" data-product-id="${product.id}">В корзину</button>
        <a class="button button-sm button-secondary" href="https://wa.me/77001234567" target="_blank">WhatsApp</a>
      </div>
    </div>
  `;
  card.querySelector('[data-action="add-to-cart"]').addEventListener('click', async () => {
    await handleAddToCart(product.id);
  });
  return card;
};

const renderProductsSection = (title, products = [], ctaLabel = 'Смотреть каталог') => {
  const wrapper = document.createElement('section');
  wrapper.className = 'section';
  wrapper.innerHTML = `
    <div class="section-heading">
      <span class="kicker">${title}</span>
      <h2>Популярные товары</h2>
    </div>
    <div class="grid grid-4" data-product-grid></div>
    <div class="section-footer">
      <a class="button button-primary" data-link href="${getRouteHref('/catalog')}">${ctaLabel}</a>
    </div>
  `;
  const grid = wrapper.querySelector('[data-product-grid]');
  products.forEach((product) => grid.appendChild(renderProductCard(product)));
  return wrapper;
};

const renderTrustSection = () => {
  const section = document.createElement('section');
  section.className = 'section section-alt';
  section.innerHTML = `
    <div class="grid grid-4 trust-grid">
      <div class="trust-card"><strong>Город</strong><span>Алматы</span></div>
      <div class="trust-card"><strong>Про подбор</strong><span>По артикулу, размеру, модели</span></div>
      <div class="trust-card trust-card-cta">
        <strong>Больше деталей</strong>
        <p>Переходите в каталог и выбирайте подходящие запчасти.</p>
        <a class="button button-primary button-sm" data-link href="${getRouteHref('/catalog')}">В каталог</a>
      </div>
      <div class="trust-card"><strong>Связь</strong><span>WhatsApp / Telegram</span></div>
    </div>
  `;
  return section;
};

const renderHome = () => {
  setPageTitle('REZO MARKET — товары для дома, ухода и повседневной жизни');
  addAnalytics({ eventType:'shop_home_view', source:'frontend' });
  const page=document.createElement('div');
  page.innerHTML = `<section class="hero-section rezo-hero"><div class="hero-copy glass-card"><p class="eyebrow">REZO MARKET · Казахстан</p><h1>Нужные товары. Удобная покупка.</h1><p class="hero-text">Ассортимент для дома, ухода и повседневной жизни. Выбирайте товар на витрине и переходите к покупке в карточке REZO MARKET на Kaspi.</p><div class="hero-actions"><a class="button button-primary" href="${REZO_KASPI_STORE}" target="_blank" rel="noopener noreferrer">Магазин на Kaspi ↗</a><a class="button button-secondary" href="#marketplace">Смотреть товары</a></div><div class="hero-proof"><span>01 / Подбор ассортимента</span><span>02 / Карточка Kaspi</span><span>03 / Заказ на площадке</span></div></div><div class="hero-orbit glass-card"><div class="orbit-glow"></div><div class="orbit-label">REZO<br><strong>MARKET</strong></div><div class="orbit-chip orbit-chip-one">HOME</div><div class="orbit-chip orbit-chip-two">CARE</div><div class="orbit-chip orbit-chip-three">STYLE</div><div class="orbit-caption">Магазин на Kaspi.kz</div></div></section><div id="marketplace"></div>`;
  page.appendChild(renderMarketplaceSection());
  page.appendChild(renderFeatureCards());
  setAppContent(page);
};

const renderCatalog = () => {
  setPageTitle('Каталог товаров — REZO MARKET');
  addAnalytics({eventType:'catalog_view',source:'frontend'});
  const page=document.createElement('div');
  page.appendChild(renderMarketplaceSection({catalog:true,search:getQueryParams().q||''}));
  setAppContent(page);
};

routeDefinitions = [
  { pattern: /^\/$/, title: 'REZO MARKET — товары для дома и повседневной жизни', action: renderHome },
  { pattern: /^\/catalog\/?$/, title: 'Каталог запчастей', action: renderCatalog },
  { pattern: /^\/catalog\/([^/]+)\/?$/, title: 'Категория', action: renderCategory },
  { pattern: /^\/product\/([^/]+)\/?$/, title: 'Товар', action: renderProduct },
  { pattern: /^\/cart\/?$/, title: 'Корзина', action: renderCart },
  { pattern: /^\/search\/?$/, title: 'Поиск', action: renderSearch },
  { pattern: /^\/assistant\/?$/, title: 'AI-помощник', action: renderAssistant },
  { pattern: /^\/selection\/?$/, title: 'Подбор детали', action: renderSelection },
  { pattern: /^\/contacts\/?$/, title: 'Контакты', action: renderContacts },
  { pattern: /^\/how-to-order\/?$/, title: 'Как заказать', action: renderHowToOrder },
  { pattern: /^\/offer\/?$/, title: 'Публичная оферта', action: renderOffer },
  { pattern: /^\/admin\/?$/, title: 'Админ-панель', action: renderAdmin },
];

const navigate = (path, options = {}) => {
  const route = path.startsWith('#') ? path : `#${path}`;
  if (window.location.hash !== route) {
    if (options.replace) {
      window.history.replaceState({}, '', route);
    } else {
      window.history.pushState({}, '', route);
    }
  }
  renderRoute();
};

const handleLinkClick = (event) => {
  const anchor = event.target.closest('[data-link]');
  if (!anchor) return;
  const href = anchor.getAttribute('href');
  if (!href || href.startsWith('http') || href.startsWith('mailto:')) return;
  event.preventDefault();
  navigate(href);
};

const matchRoute = (path) => {
  for (const route of routeDefinitions) {
    const match = path.match(route.pattern);
    if (match) return { route, params: match };
  }
  return null;
};

const renderRoute = () => {
  const path = getCurrentPath();
  const match = matchRoute(path);
  renderHeader();
  setAdminModalOpen(path === '/admin');
  if (!match) {
    renderNotFound();
    return;
  }
  const query = getQueryParams();
  match.route.action({ params: match.params, query });
  updateCartBadge();
  syncViewportWidth();
};

const handleAddToCart = async (productId) => {
  try {
    await cartStore.addToCart(productId, 1);
    state.currentCart = cartStore.getCart();
    updateCartBadge();
    showToast('Товар добавлен в корзину');
    addAnalytics({ eventType: 'add_to_cart', productId, source: 'frontend' });
  } catch (error) {
    showToast(error.message || 'Не удалось добавить товар', 'error');
  }
};

const showToast = (message, type = 'success') => {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
};

const refreshCart = async () => {
  try {
    const cart = await cartStore.initCart();
    state.currentCart = cart;
  } catch (error) {
    console.warn('[cart.refresh]', error.message);
  }
};

const initRouter = () => {
  window.addEventListener('popstate', renderRoute);
  window.addEventListener('resize', syncViewportWidth);
  document.body.addEventListener('click', handleLinkClick);
};

export const initApp = async () => {
  syncViewportWidth();
  renderShell();
  initRouter();
  try {
    const categoriesResponse = await api.fetchCategories();
    state.categories = categoriesResponse.items || [];
  } catch (error) {
    state.categories = [];
  }

  await refreshCart();
  updateCartBadge();
  renderRoute();
};
