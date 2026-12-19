import * as api from './api.js?v=2.4.0';
import { cssUrl } from './safe-url.js';
import * as adminP2 from './admin-p2.js?v=2.2.0';
import * as cartStore from './cart-store.js?v=1.6.0';
import { REZO_MARKET_PRODUCTS } from './rezo-market-products.js?v=1.5.0';

const appRoot = document.querySelector('#app');
const APP_BASE_PATH = window.location.hostname === 'alexthanks10039.github.io' ? '/rezoMarket' : '';
const IS_LOCAL_ADMIN_PREVIEW = window.location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(window.location.hostname);
const IS_DEMO_MODE = IS_LOCAL_ADMIN_PREVIEW || window.location.hostname === 'alexthanks10039.github.io';
const stripAppBasePath = (path) => APP_BASE_PATH && (path === APP_BASE_PATH || path.startsWith(APP_BASE_PATH + '/'))
  ? (path.slice(APP_BASE_PATH.length) || '/')
  : path;
let routeDefinitions;

const isDemoProduct = (product) => product?.isDemo === true;
const DEMO_CATEGORIES = [
  { id: 'demo-home', slug: 'dom-i-uhod', title: 'Дом и уход', description: 'Полезные товары для дома и повседневного ухода.' },
  { id: 'demo-beauty', slug: 'krasota-i-uhod', title: 'Красота и уход', description: 'Средства для ежедневного ухода.' },
  { id: 'demo-interior', slug: 'dom-i-interer', title: 'Дом и интерьер', description: 'Аксессуары для уютного пространства.' },
  { id: 'demo-clothes', slug: 'odezhda', title: 'Одежда', description: 'Повседневные вещи и базовый гардероб.' },
  { id: 'demo-land', slug: 'zemelnye-uchastki', title: 'Земельные участки', description: 'Пять демонстрационных участков с разными площадями, назначением и характеристиками.' },
];

const DEMO_ARTWORK = (item) => {
  const isLand = item.kind === 'land';
  const palettes = [['#dcebd8','#9fbd91'],['#e8e1cf','#b7a47c'],['#d9e7ef','#8faec1'],['#e8dfd7','#bd9b83'],['#e2e4d5','#aab28a']];
  const palette = isLand ? palettes[item.artIndex || 0] : ['#f2e8df','#d7e4ef'];
  const art = isLand
    ? '<path d="M72 82 L410 55 L456 260 L105 300 Z" fill="#fff" fill-opacity=".24" stroke="#fff" stroke-width="5"/><path d="M72 82 L410 55 L456 260 L105 300 Z" fill="none" stroke="#526f54" stroke-width="2" stroke-dasharray="8 7"/><path d="M110 105 L405 83 L430 237 L132 267 Z" fill="#8aa77d" fill-opacity=".24"/><path d="M80 190 L445 155" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".75"/><path d="M245 70 L270 285" stroke="#fff" stroke-width="5" stroke-dasharray="8 8"/><circle cx="245" cy="177" r="13" fill="#fff" stroke="#526f54" stroke-width="4"/>'
    : '<rect x="175" y="66" width="170" height="210" rx="28" fill="#fff" fill-opacity=".72"/><rect x="205" y="94" width="110" height="130" rx="18" fill="#fff" stroke="#aab5c6" stroke-width="3"/><path d="M230 125h60M230 148h60M230 171h42" stroke="#8796a8" stroke-width="7" stroke-linecap="round"/><circle cx="260" cy="248" r="10" fill="#7d92ac"/>';
  const label = isLand ? 'ЗЕМЕЛЬНЫЙ УЧАСТОК' : 'REZO MARKET';
  const detail = String(item.artLabel || item.category || 'DEMO').replace(/[&<>]/g,' ');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="420" viewBox="0 0 520 420"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="' + palette[0] + '"/><stop offset="1" stop-color="' + palette[1] + '"/></linearGradient></defs><rect width="520" height="420" rx="28" fill="url(#g)"/><circle cx="430" cy="70" r="100" fill="#fff" opacity=".18"/>' + art + '<text x="32" y="360" fill="#24364b" font-family="Arial,sans-serif" font-size="17" font-weight="700" letter-spacing="2">' + label + '</text><text x="32" y="388" fill="#24364b" font-family="Arial,sans-serif" font-size="13" opacity=".75">' + detail + '</text></svg>';
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
};
const LAND_DEMO_PRODUCTS = [
  { id:'land-001', slug:'zemlya-almaty-talgar-12', kind:'land', artIndex:0, title:'Земельный участок · Талгар, 12 соток', subtitle:'ИЖС · ровный рельеф · тихая улица', sku:'LAND-DEMO-001', brand:'REZO Land Residence', category:'Земельные участки', price:4800000, description:'Демонстрационный участок под индивидуальное жилищное строительство. Ровная площадка, прямоугольная форма и подъезд по грунтовой дороге. Все сведения, цена и параметры условные.', specs:{'Площадь':'12 соток','Местоположение':'Алматинская область, Талгар','Назначение':'ИЖС','Форма участка':'Прямоугольная, 30 × 40 м','Рельеф':'Ровный','Коммуникации':'Электричество по улице, вода рядом','Подъезд':'Грунтовая дорога','Документы':'Макет: кадастровый номер не присвоен','Окружение':'Частная застройка','Цена за сотку':'400 000 ₸'}, inStock:false },
  { id:'land-002', slug:'zemlya-kaskelen-8', kind:'land', artIndex:1, title:'Земельный участок · Каскелен, 8 соток', subtitle:'Садоводство · склон · вид на горы', sku:'LAND-DEMO-002', brand:'REZO Land Garden', category:'Земельные участки', price:3360000, description:'Демонстрационный участок для дачного и садового использования. Участок расположен на небольшом уклоне, имеет трапециевидную форму и панорамный вид. Все параметры условные.', specs:{'Площадь':'8 соток','Местоположение':'Алматинская область, Каскелен','Назначение':'Садоводство','Форма участка':'Трапеция, 22 × 38 м','Рельеф':'Уклон около 6°','Коммуникации':'Электричество рядом, центральной воды нет','Подъезд':'Асфальт до квартала, далее щебень','Документы':'Макет: эскизный план, без регистрации','Окружение':'Дачный массив','Особенность':'Открытый вид на горы','Цена за сотку':'400 000 ₸'}, inStock:false },
  { id:'land-003', slug:'zemlya-konaev-15', kind:'land', artIndex:2, title:'Земельный участок · Конаев, 15 соток', subtitle:'Коммерческое назначение · первая линия', sku:'LAND-DEMO-003', brand:'REZO Land Business', category:'Земельные участки', price:11250000, description:'Демонстрационный участок под коммерческий проект с фасадом на оживлённую улицу. Условная площадка подходит для изучения карточки участка с коммерческими параметрами.', specs:{'Площадь':'15 соток','Местоположение':'Конаев, условный городской район','Назначение':'Коммерческое','Форма участка':'Почти квадратная, 39 × 39 м','Рельеф':'Ровный, подготовленная площадка','Коммуникации':'Электричество 3 фазы, вода и канализация по границе','Подъезд':'Асфальт, первая линия','Документы':'Макет: коммерческое зонирование требует проверки','Окружение':'Смешанная коммерческая застройка','Фасад':'39 м','Цена за сотку':'750 000 ₸'}, inStock:false },
  { id:'land-004', slug:'zemlya-uzynagash-20', kind:'land', artIndex:3, title:'Земельный участок · Ұзынағаш, 20 соток', subtitle:'ЛПХ · просторный участок · хозяйственная зона', sku:'LAND-DEMO-004', brand:'REZO Land Farm', category:'Земельные участки', price:5600000, description:'Демонстрационный участок увеличенной площади для хозяйственных задач. Есть место для дома, сада и вспомогательных построек. Цена и описание условные.', specs:{'Площадь':'20 соток','Местоположение':'Алматинская область, Ұзынағаш','Назначение':'Личное подсобное хозяйство (ЛПХ)','Форма участка':'Удлинённая, 20 × 100 м','Рельеф':'Слабоволнистый','Коммуникации':'Электричество подключено, скважина (пример)','Подъезд':'Асфальтированная улица','Документы':'Макет: условный акт на землю, не действителен','Окружение':'Частные дома и хозяйственные участки','Дополнительно':'Условная хозпостройка','Цена за сотку':'280 000 ₸'}, inStock:false },
  { id:'land-005', slug:'zemlya-besagash-10', kind:'land', artIndex:4, title:'Земельный участок · Бесагаш, 10 соток', subtitle:'ИЖС · угловой · коммуникации по границе', sku:'LAND-DEMO-005', brand:'REZO Land Corner', category:'Земельные участки', price:6900000, description:'Демонстрационный угловой участок в условном коттеджном квартале. Два фасада и инженерные сети вдоль границ участка. Все характеристики вымышлены для тестирования каталога.', specs:{'Площадь':'10 соток','Местоположение':'Алматинская область, Бесагаш','Назначение':'Смешанное: ИЖС / садоводство (пример)','Форма участка':'Угловой, Г-образный, 25 × 42 м','Рельеф':'Небольшой уклон к улице','Коммуникации':'Газ, вода и электричество по границе','Подъезд':'Две асфальтированные улицы','Документы':'Макет: выписка ЕГРН отсутствует','Окружение':'Коттеджная застройка','Фасад':'25 м + 18 м','Цена за сотку':'690 000 ₸'}, inStock:false }
];
const EXTRA_DEMO_PRODUCTS = [
  { id:'demo-kitchen-storage-001', slug:'kitchen-storage-set', title:'Набор герметичных контейнеров для кухни', subtitle:'6 предметов · прозрачный пластик · крышки', sku:'RM-HOME-006', brand:'HomeLine', category:'Дом и уход', price:4290, description:'Набор контейнеров для хранения круп, макарон и других сыпучих продуктов. Демонстрационная позиция с условной ценой.', specs:{'Количество':'6 контейнеров','Материал':'Пищевой пластик','Крышка':'Герметичная, защёлкивающаяся','Объём':'0,5–2,0 л','Цвет':'Прозрачный / белый','Уход':'Ручная мойка'}, artLabel:'HOME STORAGE' }
];
const DEMO_PRODUCTS = [...REZO_MARKET_PRODUCTS, ...EXTRA_DEMO_PRODUCTS, ...LAND_DEMO_PRODUCTS].map(item => {
  const categoryTitle = item.category;
  const category = DEMO_CATEGORIES.find(c => c.title === categoryTitle) || (categoryTitle === 'Земельные участки' ? DEMO_CATEGORIES.find(c => c.slug === 'zemelnye-uchastki') : null);
  const product = { ...item, id: 'demo-' + item.id, isDemo: true, inStock: item.inStock ?? true, categoryTitle, category, images: item.images || [], specs: item.specs || { Артикул: item.sku, Статус: 'Демо' } };
  product.images = product.images.length ? product.images : [DEMO_ARTWORK({ ...product, artLabel: product.artLabel || product.categoryTitle })];
  return product;
});

const state = {
  categories: [],
  currentCart: null,
  hasRealCatalogProducts: false,
  cartError: null,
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

const readLocalStorage = (key) => {
  try { return window.localStorage.getItem(key); } catch { return null; }
};
const writeLocalStorage = (key, value) => {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
};
const removeLocalStorage = (key) => {
  try { window.localStorage.removeItem(key); return true; } catch { return false; }
};
const readSessionStorage = (key) => {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
};
const writeSessionStorage = (key, value) => {
  try { window.sessionStorage.setItem(key, value); return true; } catch { return false; }
};
const removeSessionStorage = (key) => {
  try { window.sessionStorage.removeItem(key); return true; } catch { return false; }
};

const formatMessageText = (value) => escapeHtml(value).replace(/\n/g, '<br>');

const formatPrice = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? `${number.toLocaleString('ru-RU')} ₸` : 'Цена уточняется';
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
  const safeLabel = escapeHtml(label);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#eef2fb"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#667085" font-family="Inter, sans-serif" font-size="24">${safeLabel}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const isExternalPlaceholder = (url) => {
  if (typeof url !== 'string') {
    return false;
  }

  return /(placeholder\.com|via\.placeholder\.com|placehold\.it)/i.test(url);
};

const getImageUrl = (url, label, width = 520, height = 360) => {
  if (typeof url !== 'string' || !url.trim() || isExternalPlaceholder(url)) return makePlaceholderImage(label, width, height);
  const candidate = url.trim();
  if (/^data:image\/(?:png|jpe?g|gif|webp);/i.test(candidate)) return candidate;
  try {
    const parsed = new URL(candidate, window.location.origin);
    if (parsed.protocol === 'https:' || (window.location.protocol !== 'https:' && parsed.protocol === 'http:')) return parsed.href;
  } catch {}
  return makePlaceholderImage(label, width, height);
};


const KZ_CITY_SUGGESTIONS = [
  'Астана', 'Алматы', 'Шымкент', 'Актобе', 'Караганда', 'Тараз',
  'Павлодар', 'Усть-Каменогорск', 'Семей', 'Костанай', 'Кызылорда',
  'Атырау', 'Актау', 'Уральск', 'Петропавловск', 'Кокшетау',
  'Талдыкорган', 'Туркестан', 'Жезказган', 'Экибастуз', 'Темиртау',
  'Рудный', 'Балхаш', 'Жанаозен', 'Конаев', 'Каскелен', 'Талгар',
];

const renderCitySuggestions = () => `
  <datalist id="kz-city-suggestions">
    ${KZ_CITY_SUGGESTIONS.map(city => `<option value="${escapeHtml(city)}"></option>`).join('')}
  </datalist>
`;

const isValidPhoneValue = (value) => {
  const phone = String(value || '').trim();
  if (!phone || phone.length > 24 || !/^\+?[0-9\s().-]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
};

const bindPhoneValidation = (form) => {
  form.querySelectorAll('input[name="phone"]').forEach(input => {
    const validate = () => input.setCustomValidity(isValidPhoneValue(input.value)
      ? ''
      : 'Введите номер от 8 до 15 цифр. Например: +7 777 123 45 67.');
    input.addEventListener('input', validate);
    input.addEventListener('blur', validate);
    validate();
  });
};

const getTextValue = (value) => String(value || '').trim();

const addAnalytics = async (payload) => {
  try {
    await api.sendAnalyticsEvent(payload);
  } catch (error) {
    console.warn('[analytics.error]', error.message);
  }
};

const setPageTitle = (title, description = 'REZO MARKET — онлайн-каталог товаров. Поиск, категории и удобный переход к покупке.') => {
  if (title) document.title = title;
  const ensureMeta = (selector, attributes, content) => {
    let node = document.head.querySelector(selector);
    if (!node) {
      node = document.createElement('meta');
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
      document.head.appendChild(node);
    }
    node.setAttribute('content', content);
  };
  ensureMeta('meta[name="description"]', { name: 'description' }, description);
  ensureMeta('meta[property="og:title"]', { property: 'og:title' }, title || document.title);
  ensureMeta('meta[property="og:description"]', { property: 'og:description' }, description);
  const path = getCurrentPath();
  ensureMeta('meta[name="robots"]', { name: 'robots' }, /^\/(search|cart|admin|assistant)(\/|$)/.test(path) ? 'noindex,follow' : 'index,follow');
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
  canonical.href = window.location.origin + path;
};

const syncViewportWidth = () => {
  document.documentElement.style.setProperty('--viewport-width', `${document.documentElement.clientWidth}px`);
};

const getCurrentPath = () => {
  if (window.location.hash.startsWith('#/')) {
    return window.location.hash.slice(1).split('?')[0] || '/';
  }
  const pathname = stripAppBasePath(window.location.pathname || '/');
  return pathname.endsWith('index.html') ? '/' : pathname;
};

const getQueryParams = () => {
  const source = window.location.hash.startsWith('#/')
    ? window.location.hash.slice(1)
    : window.location.search;
  const queryString = source.includes('?') ? source.split('?')[1] : source.replace(/^\?/, '');
  const params = new URLSearchParams(queryString);
  const result = {};
  params.forEach((value, key) => { result[key] = value; });
  return result;
};

const buildUrl = (path, params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && String(value).trim() !== '') search.set(key, String(value));
  });
  const query = search.toString();
  return `${path.startsWith('#/') ? path.slice(1) : path}${query ? `?${query}` : ''}`;
};

const getRouteHref = (path) => {
  const route = path.startsWith('#/') ? path.slice(1) : path;
  if (!APP_BASE_PATH || route.startsWith('http') || route.startsWith(APP_BASE_PATH + '/')) return route;
  return `${APP_BASE_PATH}${route.startsWith('/') ? route : `/${route}`}`;
};

const getAdminBackdrop = () => document.querySelector('[data-admin-backdrop]');
let adminReturnFocus = null;
const setAdminModalOpen = (isOpen) => {
  const backdrop = getAdminBackdrop();
  if (!backdrop) return;
  const wasOpen = backdrop.classList.contains('open');
  if (isOpen && !wasOpen) adminReturnFocus = document.activeElement;
  backdrop.classList.toggle('open', isOpen);
  if (isOpen) {
    const closeButton = backdrop.querySelector('.admin-close');
    closeButton?.focus();
  } else if (wasOpen) {
    const returnTarget = adminReturnFocus;
    adminReturnFocus = null;
    if (returnTarget && typeof returnTarget.focus === 'function' && document.contains(returnTarget)) returnTarget.focus();
  }
};

const updateCartBadge = () => {
  const count = state.currentCart?.itemCount || 0;
  document.querySelectorAll('[data-cart-count]').forEach((badge) => {
    badge.textContent = count > 0 ? String(count) : '';
    badge.setAttribute('aria-label', count > 0 ? `В корзине ${count} товаров` : 'Корзина пуста');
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
    <a class="skip-link" href="#main-content">Перейти к содержимому</a>
    <header class="app-header">
      <div class="app-header-inner" data-app-header></div>
    </header>
    <div class="app-frame">
      <main id="main-content" class="app-main" data-app-content tabindex="-1"></main>
      <footer class="app-footer"></footer>
      <nav class="mobile-nav" data-mobile-nav aria-label="Навигация по сайту"></nav>
    </div>
    <button class="admin-launcher" type="button" aria-label="Открыть админ-панель">⚙</button>
    <div class="admin-backdrop" data-admin-backdrop>
      <div class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
        <div class="admin-modal-header">
          <h2 id="admin-modal-title">Админ-панель</h2>
          <div class="admin-header-actions">
            <button class="admin-expand" type="button" data-admin-expand>Открыть полную админку ↗</button>
            <button class="admin-close" type="button" aria-label="Закрыть админ-панель">×</button>
          </div>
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
        if (window.location.hash === '#/admin') window.history.back();
        else { setAdminModalOpen(false); if (['/admin', '/admin/full'].includes(getCurrentPath())) navigate('/'); }
      }
    });
    document.addEventListener('keydown', (event) => {
      if (!backdrop.classList.contains('open')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (window.location.hash === '#/admin') window.history.back();
        else { setAdminModalOpen(false); if (['/admin', '/admin/full'].includes(getCurrentPath())) navigate('/'); }
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...backdrop.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter(node => node.getClientRects().length > 0 && node.getAttribute('aria-hidden') !== 'true');
      if (!focusable.length) { event.preventDefault(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !backdrop.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !backdrop.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    });
  }

  const expandButton = document.querySelector('[data-admin-expand]');
  expandButton?.addEventListener('click', () => navigate('/admin/full'));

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
  const header = document.querySelector('[data-app-header]');
  if (!header) return;
  const path = getCurrentPath();
  const navLinks = [
    { href: '/', label: 'Главная', icon: '⌂' },
    { href: '/catalog', label: 'Каталог', icon: '▦' },
    { href: '/selection', label: 'Помощь с выбором', icon: '⌕' },
    { href: '/contacts', label: 'О нас', icon: '✦' },
    { href: '/cart', label: 'Корзина', icon: '▣' },
  ];
  header.innerHTML = `<div class="header-start"><a class="brand" data-link href="${getRouteHref('/')}"><span class="brand-mark"><i></i></span><span class="brand-title">REZO <b>MARKET</b></span></a><div class="brand-subtitle">Маркетплейс повседневных решений</div></div><div class="header-center"><nav class="desktop-menu">${navLinks.map(item => createNavItem(item.href, item.label, item.icon, item.href === '/' ? path === '/' : path.startsWith(item.href))).join('')}</nav></div><div class="header-actions"><a class="header-cart" data-link href="${getRouteHref('/cart')}" aria-label="Корзина">Корзина <span data-cart-count></span></a><a class="button button-primary" data-link href="${getRouteHref('/catalog')}">Каталог <span aria-hidden="true">↗</span></a></div>`;
};

const renderFooter = () => {
  const footer = document.querySelector('.app-footer');
  if (!footer) return;
  footer.innerHTML = `<div class="footer-inner"><div class="footer-grid"><section class="footer-brand-block"><div class="footer-brand-row"><span class="footer-brand-mark"></span><div><div class="footer-brand">REZO MARKET</div><p class="footer-tagline">Товары и полезные решения</p></div></div><p class="footer-text">Онлайн-каталог товаров. Выбирайте позиции, сравнивайте характеристики и оформляйте заказ.</p><div class="footer-badges"><span>Подбор по параметрам</span><span>Алматы</span></div></section><section class="footer-panel"><h3>Каталог</h3><a data-link href="${getRouteHref('/catalog')}">Все товары</a>${state.categories.slice(0, 5).map(category => `<a data-link href="${escapeHtml(getRouteHref(`/catalog/${encodeURIComponent(category.slug)}`))}">${escapeHtml(category.title)}</a>`).join('')}</section><section class="footer-panel"><h3>Помощь</h3><a data-link href="${getRouteHref('/selection')}">Помощь с выбором</a><a data-link href="${getRouteHref('/how-to-order')}">Как заказать</a><a data-link href="${getRouteHref('/delivery')}">Доставка</a><a data-link href="${getRouteHref('/payment')}">Оплата</a><a data-link href="${getRouteHref('/returns')}">Возврат и обмен</a><a data-link href="${getRouteHref('/contacts')}">Контакты</a></section><section class="footer-cta"><h3>Нужна помощь с выбором?</h3><p>Напишите нам, если нужна помощь с выбором товара или оформлением заказа.</p><a class="button button-primary" data-link href="${getRouteHref('/selection')}">Связаться с нами</a></section></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} REZO MARKET</span><span>Онлайн-магазин · Казахстан</span></div></div>`;
};

const renderMobileNav = () => {
  const nav = document.querySelector('[data-mobile-nav]');
  if (!nav) return;
  const path = getCurrentPath();
  const items = [
    { href: '/', label: 'Главная', icon: '⌂' },
    { href: '/catalog', label: 'Каталог', icon: '▦' },
    { href: '/selection', label: 'Подбор', icon: '⌕' },
    { href: '/cart', label: 'Корзина', icon: '▣' },
    { href: '/contacts', label: 'О нас', icon: '✦' },
  ];
  nav.innerHTML = items.map(({ href, label, icon }) => {
    const active = href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
    const badge = href === '/cart' ? '<span class="cart-count-badge" data-cart-count></span>' : '';
    return `<a class="mobile-nav-item ${active ? 'active' : ''}" data-link href="${getRouteHref(href)}" ${active ? 'aria-current="page"' : ''}><span class="mobile-cart-icon">${icon}${badge}</span><span>${label}</span></a>`;
  }).join('');
};

const renderLoading = (message = 'Загрузка...') => {
  const element = document.createElement('div');
  element.className = 'page-panel loading-panel';
  element.innerHTML = `
    <div class="loading-dot-grid">
      <span></span><span></span><span></span>
    </div>
    <p>${escapeHtml(message)}</p>
  `;
  return element;
};

const renderEmptyState = (title, description, actionLabel, actionHref) => {
  const element = document.createElement('div');
  element.className = 'empty-state';
  element.innerHTML = `
    <div class="empty-state-card">
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(description)}</p>
      ${actionLabel ? `<a data-link href="${escapeHtml(getRouteHref(actionHref || '/'))}" class="button button-primary">${escapeHtml(actionLabel)}</a>` : ''}
    </div>
  `;
  return element;
};

const renderHero = () => {
  const categoriesHtml = state.categories.slice(0, 5).map((category) => `<a class="chip" data-link href="${escapeHtml(getRouteHref(`/catalog/${encodeURIComponent(category.slug)}`))}">${escapeHtml(category.title)}</a>`).join('');

  const hero = document.createElement('section');
  hero.className = 'hero-section';
  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">Алматы</p>
      <h1>Товары для дома, работы и повседневных задач</h1>
      <p class="hero-text">Находите товары по названию, категории и характеристикам.</p>
      <form class="search-row" data-home-search role="search">
        <input name="q" type="search" aria-label="Поиск товаров по названию или категории" placeholder="Введите название товара или категорию" autocomplete="off" />
        <button class="button button-primary" type="submit">Найти товар</button>
      </form>
      <div class="hero-actions">
        <a class="button button-secondary" data-link href="${getRouteHref('/selection')}">Помощь с выбором</a>
        <a class="button button-ghost" href="/selection" data-link>Связаться с менеджером</a>
      </div>
    </div>
    <div class="hero-panel">
      <div class="hero-stat-grid">
        <div class="hero-stat">
          <strong>REZO</strong>
          <span>товаров и категорий</span>
        </div>
        <div class="hero-stat">
          <strong>WhatsApp и Telegram</strong>
          <span>быстрая связь</span>
        </div>
        <div class="hero-stat hero-stat-cta">
          <strong>В каталог</strong>
          <p>Переходите в каталог и выбирайте нужные товары за несколько кликов.</p>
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
  const categoriesHtml = state.categories.slice(0, 5).map((category) => `<a class="chip" data-link href="${escapeHtml(getRouteHref(`/catalog/${encodeURIComponent(category.slug)}`))}">${escapeHtml(category.title)}</a>`).join('');
  const section = document.createElement('section');
  section.className = 'section section-chip-band';
  section.innerHTML = `
    <div class="hero-chips">${categoriesHtml}</div>
  `;
  return section;
};

const renderFeatureCards = () => {
  const element=document.createElement('section');
  element.className='section rezo-features';
  element.innerHTML=`<div class="section-heading"><span class="kicker">Покупка без лишних шагов</span><h2>Витрина REZO MARKET</h2><p>Мы показываем товары и ведём прямо к карточкам продавца на торговой площадке.</p></div><div class="grid grid-3"><article class="feature-card glass-card"><span class="feature-index">01</span><h3>Подбор ассортимента</h3><p>Разнообразный ассортимент для повседневных задач, работы, дома и отдыха.</p></article><article class="feature-card glass-card"><span class="feature-index">02</span><h3>Прямая ссылка на товар</h3><p>Карточки могут вести на предложения REZO MARKET на Kaspi и других торговых площадках.</p></article><article class="feature-card glass-card"><span class="feature-index">03</span><h3>Покупка на площадке</h3><p>Актуальные наличие, способы оплаты и доставки смотрите на Kaspi перед заказом.</p></article></div>`;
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
    <p class="catalog-empty-note" data-empty-categories hidden>Новые категории REZO MARKET появятся здесь после загрузки актуального ассортимента.</p>
  `;

  const grid = element.querySelector('[data-category-grid]');
  state.categories.forEach((category) => {
    const card = document.createElement('a');
    card.className = 'category-card';
    card.setAttribute('data-link', '');
    card.href = getRouteHref(`/catalog/${encodeURIComponent(category.slug)}`);
    card.innerHTML = `
      <div class="category-card-image"></div>
      <div class="category-card-body">
        <h3>${escapeHtml(category.title)}</h3>
        <p>${escapeHtml(category.description)}</p>
      </div>
    `;
    grid.appendChild(card);
  });

  if (!state.categories.length) {
    element.querySelector('[data-empty-categories]').hidden = false;
  }
  return element;
};

const getMarketplaceLinks = (product) => {
  const candidates = [
    ...(Array.isArray(product?.marketplaces) ? product.marketplaces : []),
    ...(Array.isArray(product?.externalLinks) ? product.externalLinks : []),
    ...(Array.isArray(product?.sourceLinks) ? product.sourceLinks : []),
    { name: 'Kaspi', url: product?.kaspiUrl },
    { name: 'Магазин', url: product?.marketplaceUrl || product?.externalUrl || product?.sourceUrl },
  ];
  const seen = new Set();
  return candidates.map((item) => {
    const url = typeof item === 'string' ? item : item?.url || item?.href;
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return null;
      const key = parsed.href;
      if (seen.has(key)) return null;
      seen.add(key);
      const host = parsed.hostname.toLowerCase();
      const inferred = host.includes('kaspi') ? 'Kaspi' : host.includes('wildberries') ? 'Wildberries' : host.includes('ozon') ? 'Ozon' : host.replace(/^www\./, '');
      return { name: String(item?.name || item?.title || inferred), url: parsed.href };
    } catch { return null; }
  }).filter(Boolean).slice(0, 3);
};

const renderMarketplaceActions = (product, compact = false) => {
  const links = getMarketplaceLinks(product);
  if (!links.length) return '';
  return `<div class="marketplace-actions ${compact ? 'is-compact' : ''}">${links.map((item) => `<a class="marketplace-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="Открыть товар на ${escapeHtml(item.name)}"><span>Купить на ${escapeHtml(item.name)}</span><span aria-hidden="true">↗</span></a>`).join('')}</div>`;
};

const renderProductCard = (product) => {
  const card = document.createElement('article');
  const marketplaceLinks = getMarketplaceLinks(product);
  const kaspiOnly = product.purchaseChannel === 'kaspi';
  card.className = 'product-card';
  card.innerHTML = `
    <a class="product-card-link" data-link href="${escapeHtml(getRouteHref(`/product/${encodeURIComponent(product.slug)}`))}" aria-label="Подробнее: ${escapeHtml(product.title)}"></a>
    <div class="product-card-visual">
      <div class="product-card-image" role="img" aria-label="${escapeHtml(product.title)}" style="background-image:${escapeHtml(cssUrl(getImageUrl(product.images?.[0], 'Фото нет', 520, 420)))}"></div>
      <span class="product-card-status ${product.isDemo ? 'is-demo' : product.inStock === true ? 'is-stock' : 'is-order'}"><i></i>${product.isDemo ? 'Демо' : product.inStock === true ? 'В наличии' : 'Уточнить наличие'}</span>
      ${product.brand ? `<span class="product-card-brand">${escapeHtml(product.brand)}</span>` : ''}
    </div>
    <div class="product-card-body">
      <div class="product-card-category">${escapeHtml(product.category?.title || product.categoryTitle || 'REZO MARKET')}</div>
      <h3>${escapeHtml(product.title)}</h3>
      <p class="product-meta">${escapeHtml(product.sku || 'Артикул уточняется')}</p>
      <div class="product-card-bottom">
        <div class="product-price">
          <strong>${product.price != null ? formatPrice(product.price) : 'Цена уточняется'}</strong>
          ${product.oldPrice ? `<span class="old-price">${formatPrice(product.oldPrice)}</span>` : ''}
        </div>
        <span class="product-card-arrow" aria-hidden="true">↗</span>
      </div>
      ${marketplaceLinks.length ? renderMarketplaceActions(product, true) : ''}
      <div class="product-actions">
        ${product.isDemo ? '<span class="demo-order-note">Демонстрационная позиция</span>' : kaspiOnly ? '<span class="demo-order-note">Покупка через Kaspi</span>' : '<button class="button button-sm button-secondary" data-action="add-to-cart" data-product-id="' + escapeHtml(product.id) + '">В корзину</button>'}
        ${product.isDemo ? '' : '<button class="button button-sm button-ghost" data-action="add-favorite" data-product-id="' + escapeHtml(product.id) + '" aria-label="Добавить в избранное">♡</button>'}
        <a class="product-details-link" data-link href="${escapeHtml(getRouteHref(`/product/${encodeURIComponent(product.slug)}`))}">Подробнее</a>
      </div>
    </div>
  `;
  card.querySelector('[data-action="add-to-cart"]')?.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    await handleAddToCart(product.id);
  });
  card.querySelector('[data-action="add-favorite"]')?.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const token = readLocalStorage('rezo_market_account_token');
    if (!token) { navigate('/account'); showToast('Подтвердите телефон, чтобы сохранять избранное'); return; }
    try {
      await api.addAccountFavorite(product.id, token);
      showToast('Товар добавлен в избранное');
    } catch (error) {
      showToast(error.message || 'Не удалось добавить товар. Подтвердите телефон.', 'error');
    }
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
      <div class="trust-card"><strong>Про подбор</strong><span>По названию, категории, бренду</span></div>
      <div class="trust-card trust-card-cta">
        <strong>Больше возможностей</strong>
        <p>Переходите в каталог и выбирайте подходящие товары.</p>
        <a class="button button-primary button-sm" data-link href="${getRouteHref('/catalog')}">В каталог</a>
      </div>
      <div class="trust-card"><strong>Связь</strong><span>Форма запроса</span></div>
    </div>
  `;
  return section;
};

const renderHome = async () => {
  setPageTitle('REZO MARKET — товары на каждый день');
  addAnalytics({ eventType: 'shop_home_view', source: 'frontend' });
  const page = document.createElement('div');
  page.innerHTML = '<section class="rezo-home-banner"><div class="rezo-banner-content"><span class="rezo-banner-kicker">REZO MARKET · ALMATY</span><h1>Всё нужное.<br><em>В одном месте.</em></h1><p>Открывайте каталог, находите интересные товары и выбирайте удобный способ покупки.</p><div class="rezo-banner-actions"><a class="button button-primary rezo-banner-cta" data-link href="/catalog">Перейти в каталог <span>↗</span></a><a class="rezo-banner-about" data-link href="/contacts">Познакомиться с нами</a><a class="rezo-banner-about" data-link href="/sitemap">Карта сайта ↗</a></div><div class="rezo-banner-foot"><span>01 / DISCOVER</span><span>Товары для повседневной жизни</span></div></div><div class="rezo-banner-art"><div class="rezo-art-ring ring-a"></div><div class="rezo-art-ring ring-b"></div><div class="rezo-art-orb orb-a"></div><div class="rezo-art-orb orb-b"></div><div class="rezo-art-glass"><span>REZO</span><strong>MARKET</strong><small>SHOP · DISCOVER · CHOOSE</small></div><span class="rezo-art-tag tag-a">YOUR DAILY PICKS</span><span class="rezo-art-tag tag-b">ALMATY / KZ</span></div></section><section class="section rezo-home-products"><div class="section-heading"><span class="kicker">Витрина</span><h2>Популярное для знакомства</h2><p>Актуальные предложения из каталога REZO MARKET.</p></div><div class="grid grid-4" data-home-demo-grid></div><div class="section-footer"><a class="button button-primary" data-link href="/catalog">Смотреть весь каталог ↗</a></div></section>';
  const grid = page.querySelector('[data-home-demo-grid]');
  if (IS_DEMO_MODE) DEMO_PRODUCTS.forEach(product => grid.appendChild(renderProductCard(product)));
  else grid.appendChild(renderLoading('Загружаем актуальные товары…'));
  setAppContent(page);
  try {
    const response = await api.fetchProducts({ page: 1, limit: 4, sort: 'newest' });
    const realProducts = (response.items || []).filter(product => !isDemoProduct(product));
    grid.innerHTML = '';
    if (realProducts.length) {
      realProducts.slice(0, 4).forEach(product => grid.appendChild(renderProductCard(product)));
      const intro = page.querySelector('.rezo-home-products .section-heading p');
      if (intro) intro.textContent = 'Подборка товаров из актуального каталога REZO MARKET.';
    } else if (IS_DEMO_MODE) {
      DEMO_PRODUCTS.forEach(product => grid.appendChild(renderProductCard(product)));
    } else {
      grid.appendChild(renderEmptyState('Каталог пока пуст', 'Актуальные товары появятся здесь после публикации ассортимента.', 'Открыть каталог', '/catalog'));
    }
  } catch (error) {
    console.warn('[home.catalog_preview]', error.message);
    grid.innerHTML = '';
    if (IS_DEMO_MODE) DEMO_PRODUCTS.forEach(product => grid.appendChild(renderProductCard(product)));
    else grid.appendChild(renderEmptyState('Витрина временно недоступна', 'Не удалось загрузить актуальные товары. Повторите попытку позже.', 'Открыть каталог', '/catalog'));
  }
};

const SITEMAP_SECTIONS = [
  { title: 'Магазин', links: [['Главная','/'],['Каталог товаров','/catalog'],['Корзина','/cart'],['Помощь с выбором','/selection'],['AI-помощник','/assistant'],['Личный кабинет','/account']] },
  { title: 'Информация', links: [['О магазине','/contacts'],['Как заказать','/how-to-order'],['Доставка','/delivery'],['Оплата','/payment'],['Возврат и обмен','/returns'],['Условия покупки','/offer']] },
  { title: 'Управление', links: [['Админ-панель','/admin']] },
];
const renderSitemap = () => {
  setPageTitle('Карта сайта — REZO MARKET', 'Все основные разделы и страницы REZO MARKET в одном месте.');
  const page = document.createElement('section');
  page.className = 'section sitemap-page';
  page.innerHTML = `<div class="catalog-breadcrumb"><a data-link href="${getRouteHref('/')}">Главная</a><span>/</span><span>Карта сайта</span></div>
    <div class="section-heading"><span class="kicker">Навигация</span><h1>Карта сайта</h1><p>Все основные разделы REZO MARKET собраны в одном месте.</p></div>
    <div class="sitemap-grid">${SITEMAP_SECTIONS.map((section,index)=>`<section class="sitemap-card"><span class="sitemap-index">0${index+1}</span><h2>${section.title}</h2><ul>${section.links.map(([label,href])=>`<li><a data-link href="${getRouteHref(href)}"><span>${label}</span><span aria-hidden="true">↗</span></a></li>`).join('')}</ul></section>`).join('')}</div>
    <p class="sitemap-note">Список статический и будет обновляться вручную по мере добавления разделов.</p>`;
  setAppContent(page);
};

const renderCatalog = async () => {
  const params = getQueryParams();
  const filters = {
    q: params.q || '',
    brand: params.brand || '',
    inStock: params.inStock || '',
    minPrice: params.minPrice || '',
    maxPrice: params.maxPrice || '',
    sort: params.sort || 'newest',
    page: Math.max(1, Number(params.page) || 1),
    limit: 24,
  };
  setPageTitle('Каталог товаров — REZO MARKET');
  addAnalytics({ eventType: 'catalog_view', source: 'frontend' });
  const page = document.createElement('div');
  page.appendChild(renderLoading('Загружаем каталог товаров...'));
  setAppContent(page);
  try {
    const [response, options] = await Promise.all([
      api.fetchProducts({ ...filters, search: filters.q }),
      api.fetchFilterOptions().catch(() => ({})),
    ]);
    const apiItems = (response.items || []).filter(product => !isDemoProduct(product));
    const qText = filters.q.trim().toLowerCase();
    let demoItems = (!IS_DEMO_MODE || state.hasRealCatalogProducts) ? [] : DEMO_PRODUCTS.filter(product => !qText || [product.title, product.subtitle, product.categoryTitle, product.sku, product.description].join(' ').toLowerCase().includes(qText));
    if (filters.brand) demoItems = demoItems.filter(product => product.brand === filters.brand);
    if (filters.minPrice) demoItems = demoItems.filter(product => Number(product.price) >= Number(filters.minPrice));
    if (filters.maxPrice) demoItems = demoItems.filter(product => Number(product.price) <= Number(filters.maxPrice));
    if (filters.inStock === 'true') demoItems = demoItems.filter(product => product.inStock === true);
    if (filters.inStock === 'false') demoItems = demoItems.filter(product => product.inStock !== true);
    if (filters.sort === 'price_asc') demoItems.sort((a,b) => a.price - b.price);
    if (filters.sort === 'price_desc') demoItems.sort((a,b) => b.price - a.price);
    const visibleItems = [...apiItems, ...demoItems];
    const total = state.hasRealCatalogProducts ? Number(response.total || apiItems.length) : visibleItems.length;
    const pageItems = state.hasRealCatalogProducts ? apiItems : visibleItems.slice((filters.page - 1) * filters.limit, filters.page * filters.limit);
    const totalPages = Math.max(1, Math.ceil(total / filters.limit));
    const section = document.createElement('section');
    section.className = 'section catalog-page';
    section.innerHTML = `<div class="catalog-breadcrumb"><a data-link href="${getRouteHref('/')}">Главная</a><span>/</span><span>Каталог</span></div><div class="section-heading"><span class="kicker">Каталог товаров</span><h1>Каталог REZO MARKET</h1><p>Ищите товары по названию, бренду и характеристикам. Сравнивайте предложения и выбирайте удобный способ покупки.</p></div><div class="catalog-layout"><aside class="catalog-sidebar"><div class="catalog-side-block"><h3>Категории</h3><a class="catalog-side-link ${!params.category ? 'active' : ''}" data-link href="${getRouteHref('/catalog')}">Все категории</a>${state.categories.map(category => `<a class="catalog-side-link ${params.category === category.slug ? 'active' : ''}" data-link href="${escapeHtml(getRouteHref('/catalog/' + encodeURIComponent(category.slug)))}">${escapeHtml(category.title)}<small>${Number(category.productsCount || 0)}</small></a>`).join('')}</div><div class="catalog-side-block"><h3>Нужна помощь?</h3><p>Не нашли нужный товар? Расскажите, что ищете, и мы поможем.</p><a class="button button-secondary button-sm" data-link href="${getRouteHref('/selection')}">Помощь с выбором</a></div></aside><div class="catalog-main"><form class="catalog-filter-panel glass-card" data-catalog-filters><div class="catalog-search-line"><input name="q" type="search" value="${escapeHtml(filters.q)}" placeholder="Название товара, бренд или ключевое слово"><button class="button button-primary" type="submit">Найти</button></div><div class="catalog-filter-grid"><label>Бренд<select name="brand"><option value="">Все бренды</option>${(options.brands || []).map(v => `<option value="${escapeHtml(v)}" ${filters.brand === v ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('')}</select></label><label>Наличие<select name="inStock"><option value="">Любое</option><option value="true" ${filters.inStock === 'true' ? 'selected' : ''}>В наличии</option><option value="false" ${filters.inStock === 'false' ? 'selected' : ''}>Под заказ</option></select></label><label>Цена от, ₸<input name="minPrice" type="number" min="0" step="1" value="${escapeHtml(filters.minPrice)}" placeholder="От"></label><label>Цена до, ₸<input name="maxPrice" type="number" min="0" step="1" value="${escapeHtml(filters.maxPrice)}" placeholder="До"></label><label>Сортировка<select name="sort"><option value="newest" ${filters.sort === 'newest' ? 'selected' : ''}>Сначала новые</option><option value="price_asc" ${filters.sort === 'price_asc' ? 'selected' : ''}>Сначала дешевле</option><option value="price_desc" ${filters.sort === 'price_desc' ? 'selected' : ''}>Сначала дороже</option><option value="in_stock" ${filters.sort === 'in_stock' ? 'selected' : ''}>Сначала в наличии</option><option value="discount" ${filters.sort === 'discount' ? 'selected' : ''}>По скидке</option></select></label></div><div class="catalog-filter-actions"><button class="button button-primary" type="submit">Применить фильтры</button><a class="button button-ghost" data-link href="${getRouteHref('/catalog')}">Сбросить</a></div></form><div class="catalog-results-head"><strong>${total} ${formatItemsCount(total)}</strong><span>Страница ${filters.page} из ${totalPages}</span></div><div class="grid grid-3 catalog-product-grid" data-catalog-products></div><div class="catalog-pagination" data-catalog-pagination></div></div></div>`;
    const grid = section.querySelector('[data-catalog-products]');
    if (pageItems.length) pageItems.forEach(product => grid.appendChild(renderProductCard(product)));
    else grid.appendChild(renderEmptyState('Каталог обновляется', 'В этой категории пока нет опубликованных товаров. Новые позиции появятся после обновления ассортимента.', 'О магазине', '/contacts'));
    const form = section.querySelector('[data-catalog-filters]');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(form);
      const next = Object.fromEntries(data.entries());
      if (params.category) next.category = params.category;
      navigate(buildUrl('/catalog', { ...next, page: 1 }));
    });
    const pagination = section.querySelector('[data-catalog-pagination]');
    if (filters.page > 1) pagination.insertAdjacentHTML('beforeend', `<a class="button button-secondary" data-link href="${getRouteHref(buildUrl('/catalog', { ...filters, page: filters.page - 1 }))}">← Назад</a>`);
    if (filters.page < totalPages) pagination.insertAdjacentHTML('beforeend', `<a class="button button-primary" data-link href="${getRouteHref(buildUrl('/catalog', { ...filters, page: filters.page + 1 }))}">Следующая →</a>`);
    setAppContent(section);
  } catch (error) {
    if (!IS_DEMO_MODE || state.hasRealCatalogProducts) {
      setAppContent(renderEmptyState('Каталог временно недоступен', 'Не удалось получить список товаров. Проверьте подключение к серверу.', 'На главную', '/'));
      return;
    }
    const query = filters.q.trim().toLowerCase();
    let demoItems = DEMO_PRODUCTS.filter(product => !query || [product.title, product.subtitle, product.categoryTitle, product.sku, product.description].join(' ').toLowerCase().includes(query));
    if (filters.minPrice) demoItems = demoItems.filter(product => Number(product.price) >= Number(filters.minPrice));
    if (filters.maxPrice) demoItems = demoItems.filter(product => Number(product.price) <= Number(filters.maxPrice));
    if (filters.sort === 'price_asc') demoItems.sort((a, b) => a.price - b.price);
    if (filters.sort === 'price_desc') demoItems.sort((a, b) => b.price - a.price);
    const section = document.createElement('section');
    section.className = 'section catalog-page';
    section.innerHTML = `<div class="catalog-breadcrumb"><a data-link href="${getRouteHref('/')}">Главная</a><span>/</span><span>Каталог</span></div><div class="section-heading"><span class="kicker">Демонстрационный режим</span><h1>Каталог REZO MARKET</h1><p>Просмотр интерфейса без подключения к серверу. Данные и цены демонстрационные.</p></div><div class="catalog-filter-panel glass-card"><form data-preview-catalog-search class="catalog-search-line"><input name="q" type="search" value="${escapeHtml(filters.q)}" placeholder="Поиск по демонстрационным товарам"><button class="button button-primary" type="submit">Найти</button></form></div><div class="catalog-results-head"><strong>${demoItems.length} ${formatItemsCount(demoItems.length)}</strong><span>Демо-каталог</span></div><div class="grid grid-3 catalog-product-grid" data-preview-catalog-grid></div></section>`;
    const grid = section.querySelector('[data-preview-catalog-grid]');
    if (demoItems.length) demoItems.forEach(product => grid.appendChild(renderProductCard(product)));
    else grid.appendChild(renderEmptyState('Ничего не найдено', 'Попробуйте изменить поисковый запрос.', 'Сбросить поиск', '/catalog'));
    section.querySelector('[data-preview-catalog-search]').addEventListener('submit', event => {
      event.preventDefault();
      navigate(buildUrl('/catalog', { q: new FormData(event.currentTarget).get('q') }));
    });
    setAppContent(section);
  }
};

const renderCategory = async ({ params }) => {
  const slug = params[1];
  addAnalytics({ eventType: 'category_view', categoryId: slug, source: 'frontend' });

  const page = document.createElement('div');
  page.appendChild(renderLoading('Загружаем категорию...'));
  setAppContent(page);

  try {
    if (!state.categories.some(category => category.slug === slug)) {
      setAppContent(renderEmptyState('Категория не найдена', 'Этот раздел пока не входит в актуальный каталог REZO MARKET.', 'Открыть каталог', '/catalog'));
      return;
    }
    const categoryInfo = state.categories.find(item => item.slug === slug);
    setPageTitle(`${categoryInfo.title} — REZO MARKET, Алматы`, `Каталог ${categoryInfo.title.toLowerCase()} в REZO MARKET. Сравните товары, цены и характеристики.`);
    const response = state.hasRealCatalogProducts
      ? await api.fetchCategory(slug)
      : { category: categoryInfo, products: [] };
    const categoryQuery = getQueryParams();
    const categoryFilters = {
      brand: categoryQuery.brand || '',
      minPrice: categoryQuery.minPrice || '',
      maxPrice: categoryQuery.maxPrice || '',
      sort: categoryQuery.sort || 'newest',
      page: Math.max(1, Number(categoryQuery.page) || 1),
      limit: 24,
    };
    const [catalogPage, filterOptions] = state.hasRealCatalogProducts
      ? await Promise.all([api.fetchProducts({ category: slug, ...categoryFilters }), api.fetchFilterOptions().catch(() => ({}))])
      : [{ items: [], total: 0 }, {}];
    const section = document.createElement('section');
    section.className = 'section';
    section.innerHTML = `
      <div class="section-heading">
        <span class="kicker">${escapeHtml(response.category.title)}</span>
        <h1>${escapeHtml(response.category.title)} — товары в Алматы</h1>
        <p>${escapeHtml(response.category.description || 'Товары категории REZO MARKET.')}</p>
      </div>
      <form class="catalog-filter-panel glass-card category-filter-panel" data-category-filter>
        <div class="catalog-filter-grid">
          <label>Бренд<select name="brand"><option value="">Все бренды</option>${(filterOptions.brands || []).map(value => `<option value="${escapeHtml(value)}" ${categoryFilters.brand === value ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}</select></label>
          <label>Цена от, ₸<input name="minPrice" type="number" min="0" step="1" value="${escapeHtml(categoryFilters.minPrice)}" placeholder="От"></label>
          <label>Цена до, ₸<input name="maxPrice" type="number" min="0" step="1" value="${escapeHtml(categoryFilters.maxPrice)}" placeholder="До"></label>
          <label>Сортировка<select name="sort"><option value="newest" ${categoryFilters.sort === 'newest' ? 'selected' : ''}>Сначала новые</option><option value="price_asc" ${categoryFilters.sort === 'price_asc' ? 'selected' : ''}>Сначала дешевле</option><option value="price_desc" ${categoryFilters.sort === 'price_desc' ? 'selected' : ''}>Сначала дороже</option><option value="in_stock" ${categoryFilters.sort === 'in_stock' ? 'selected' : ''}>Сначала в наличии</option></select></label>
        </div>
        <div class="catalog-filter-actions"><button class="button button-primary" type="submit">Применить</button><a class="button button-ghost" data-link href="/catalog/${encodeURIComponent(slug)}">Сбросить</a></div>
      </form>
      <div class="catalog-results-head"><strong data-category-total></strong><span data-category-pages></span></div>
      <div class="grid grid-4" data-product-grid></div>
      <div class="catalog-pagination" data-category-pagination></div>
      <div class="section-footer">
        <a class="button button-primary" data-link href="${getRouteHref('/selection')}">Нужна помощь с выбором?</a>
      </div>
    `;
    const grid = section.querySelector('[data-product-grid]');
    let visibleProducts = state.hasRealCatalogProducts
      ? (catalogPage.items || []).filter(product => !isDemoProduct(product))
      : DEMO_PRODUCTS.filter(product => product.category?.slug === slug);
    if (!state.hasRealCatalogProducts) {
      if (categoryFilters.brand) visibleProducts = visibleProducts.filter(product => product.brand === categoryFilters.brand);
      if (categoryFilters.minPrice) visibleProducts = visibleProducts.filter(product => Number(product.price) >= Number(categoryFilters.minPrice));
      if (categoryFilters.maxPrice) visibleProducts = visibleProducts.filter(product => Number(product.price) <= Number(categoryFilters.maxPrice));
      if (categoryFilters.sort === 'price_asc') visibleProducts.sort((a,b) => a.price - b.price);
      if (categoryFilters.sort === 'price_desc') visibleProducts.sort((a,b) => b.price - a.price);
    }
    const total = state.hasRealCatalogProducts ? Number(catalogPage.total || 0) : visibleProducts.length;
    const totalPages = Math.max(1, Math.ceil(total / categoryFilters.limit));
    const pageProducts = state.hasRealCatalogProducts ? visibleProducts : visibleProducts.slice((categoryFilters.page - 1) * categoryFilters.limit, categoryFilters.page * categoryFilters.limit);
    section.querySelector('[data-category-total]').textContent = `${total} ${formatItemsCount(total)}`;
    section.querySelector('[data-category-pages]').textContent = `Страница ${categoryFilters.page} из ${totalPages}`;
    if (!pageProducts.length) {
      grid.appendChild(renderEmptyState('Товаров нет', 'В этой категории пока нет доступных товаров.', 'Связаться с нами', '/selection'));
    } else {
      pageProducts.forEach(product => grid.appendChild(renderProductCard(product)));
    }
    section.querySelector('[data-category-filter]').addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      navigate(buildUrl(`/catalog/${encodeURIComponent(slug)}`, { ...values, page: 1 }));
    });
    const pagination = section.querySelector('[data-category-pagination]');
    if (categoryFilters.page > 1) pagination.insertAdjacentHTML('beforeend', `<a class="button button-secondary" data-link href="${getRouteHref(buildUrl(`/catalog/${encodeURIComponent(slug)}`, { ...categoryFilters, page: categoryFilters.page - 1 }))}">← Назад</a>`);
    if (categoryFilters.page < totalPages) pagination.insertAdjacentHTML('beforeend', `<a class="button button-primary" data-link href="${getRouteHref(buildUrl(`/catalog/${encodeURIComponent(slug)}`, { ...categoryFilters, page: categoryFilters.page + 1 }))}">Следующая →</a>`);
    setAppContent(section);
  } catch (error) {
    const category = (!IS_DEMO_MODE || state.hasRealCatalogProducts) ? null : DEMO_CATEGORIES.find(item => item.slug === slug);
    const products = (!IS_DEMO_MODE || state.hasRealCatalogProducts) ? [] : DEMO_PRODUCTS.filter(product => product.category?.slug === slug);
    if (!category) { setAppContent(renderEmptyState('Категория не найдена', 'Попробуйте вернуться в каталог.', 'В каталог', '/catalog')); return; }
    const section = document.createElement('section'); section.className = 'section';
    section.innerHTML = '<div class="section-heading"><span class="kicker">Демо-категория</span><h1>' + escapeHtml(category.title) + '</h1><p>' + escapeHtml(category.description) + '</p></div><div class="grid grid-4" data-demo-category-grid></div>';
    const grid = section.querySelector('[data-demo-category-grid]'); products.forEach(product => grid.appendChild(renderProductCard(product))); setAppContent(section);
  }
};

const renderProduct = async ({ params }) => {
  const slug = params[1];
  setPageTitle(`${slug} - купить в Алматы`);
  addAnalytics({ eventType: 'product_view', productId: slug, source: 'frontend' });

  const page = document.createElement('div');
  page.appendChild(renderLoading('Загружаем товар...'));
  setAppContent(page);

  try {
    const demoProduct = IS_DEMO_MODE ? DEMO_PRODUCTS.find(item => item.slug === slug) : null;
    const response = demoProduct ? { product: demoProduct } : await api.fetchProduct(slug);
    const product = response.product || response;
    if (!product || (isDemoProduct(product) && !demoProduct)) {
      setAppContent(renderEmptyState('Товар недоступен', 'Эта демонстрационная позиция не входит в актуальный каталог REZO MARKET.', 'Открыть каталог', '/catalog'));
      return;
    }
    setPageTitle(`${product.title} — REZO MARKET`, `${String(product.description || product.title).slice(0, 150)}. Характеристики и доступный способ покупки.`);
    const section = document.createElement('section');
    section.className = 'section product-page';
    section.innerHTML = `
      <div class="product-header">
        <div class="product-image" role="img" aria-label="Фото товара: ${escapeHtml(product.title)}" style="background-image:${escapeHtml(cssUrl(getImageUrl(product.images?.[0], 'Фото нет', 520, 360)))}"></div>
        <div class="product-details">
          <span class="badge ${product.isDemo ? 'badge-warning' : product.inStock === true ? 'badge-success' : 'badge-warning'}">${product.isDemo ? 'Демо-позиция' : product.inStock === true ? 'В наличии' : 'Уточнить наличие'}</span>
          <h1>${escapeHtml(product.title)}</h1>
          <p class="product-subtitle">${product.sku ? `Артикул: ${escapeHtml(product.sku)}` : 'Характеристики товара'}</p>
          <div class="product-price-large">
            <strong>${product.price != null ? formatPrice(product.price) : 'Цена уточняется'}</strong>
            ${product.oldPrice ? `<span class="old-price">${formatPrice(product.oldPrice)}</span>` : ''}
          </div>
          ${renderMarketplaceActions(product)}
          <div class="product-actions product-actions-row">
            ${product.isDemo ? '<span class="demo-order-note">Демонстрационная карточка. Оформление заказа отключено.</span>' : product.purchaseChannel === 'kaspi' ? '<span class="demo-order-note">Покупка и оплата доступны на Kaspi.</span>' : '<button class="button button-primary" data-add-product="' + escapeHtml(product.id) + '">В корзину</button>'}
            <a class="button button-secondary" href="/selection" data-link>Помощь с выбором</a>
          </div>
          <div class="product-actions product-actions-row">
            <a data-link href="${getRouteHref('/selection')}" class="button button-ghost">Подобрать похожий товар</a>
            <a data-link href="${getRouteHref('/assistant')}" class="button button-ghost">Задать вопрос AI</a>
          </div>
        </div>
      </div>
      <div class="product-info-grid">
        <article class="product-info-card">
          <h3>Описание</h3>
          <p>${escapeHtml(product.description || 'Описание и характеристики уточняются. Свяжитесь с менеджером, если нужна дополнительная информация.')}</p>
        </article>
        <article class="product-info-card">
          <h3>Характеристики</h3>
          <ul class="spec-list">
            ${Object.entries(product.specs || {}).map(([key, value]) => `<li><strong>${escapeHtml(key)}:</strong> ${escapeHtml(value)}</li>`).join('')}
          </ul>
          
        </article>
      </div>
      <section class="section sub-section">
        <div class="section-heading">
          <span class="kicker">С этим товаром также смотрят</span>
          <h2>Похожие товары</h2>
        </div>
        <div class="grid grid-4" data-analogs-grid></div>
      </section>
    `;

    section.querySelector('[data-add-product]')?.addEventListener('click', async () => {
      await handleAddToCart(product.id);
    });

    const analogsGrid = section.querySelector('[data-analogs-grid]');
    const analogs = product.analogs || [];
    if (!analogs.length) {
      analogsGrid.appendChild(renderEmptyState('Нет аналогов', 'Свяжитесь с менеджером, чтобы уточнить информацию о товаре.', 'Помощь с выбором', '/selection'));
    } else {
      analogs.forEach((analog) => analogsGrid.appendChild(renderProductCard(analog)));
    }

    setAppContent(section);
  } catch (error) {
    const product = IS_DEMO_MODE ? DEMO_PRODUCTS.find(item => item.slug === slug) : null;
    if (!product) {
      const unavailable = error.status !== 404;
      setAppContent(renderEmptyState(unavailable ? 'Товар временно недоступен' : 'Товар не найден', unavailable ? 'Не удалось загрузить карточку товара. Повторите попытку позже.' : 'Проверьте ссылку или вернитесь в каталог.', 'В каталог', '/catalog'));
      return;
    }
    const section = document.createElement('section'); section.className = 'section product-page';
    section.innerHTML = '<div class="catalog-breadcrumb"><a data-link href="' + getRouteHref('/catalog') + '">Каталог</a><span>/</span><span>' + escapeHtml(product.categoryTitle) + '</span></div><div class="product-header"><div class="product-image" role="img" aria-label="Фото товара: ' + escapeHtml(product.title) + '" style="background-image:' + escapeHtml(cssUrl(getImageUrl(product.images?.[0], 'Демо-изображение', 900, 720))) + '"></div><div class="product-details"><span class="badge badge-warning">Демонстрационный товар · пример</span><h1>' + escapeHtml(product.title) + '</h1><p class="product-subtitle">' + escapeHtml(product.subtitle || product.sku || '') + '</p><div class="product-price-large"><strong>' + formatPrice(product.price) + '</strong></div>' + renderMarketplaceActions(product) + '<p class="demo-order-note">Демонстрационная карточка. Цена, наличие и характеристики условные. Заказ и оплата для этой позиции отключены.</p><a class="button button-primary" data-link href="' + getRouteHref('/catalog') + '">Вернуться в каталог</a></div></div><div class="product-info-grid"><article class="product-info-card"><h3>Описание</h3><p>' + escapeHtml(product.description || '') + '</p></article><article class="product-info-card"><h3>Характеристики</h3><ul class="spec-list">' + Object.entries({Артикул:product.sku || 'Демо',Категория:product.categoryTitle,...(product.specs || {})}).map(([key,value]) => '<li><strong>' + escapeHtml(key) + ':</strong> ' + escapeHtml(value) + '</li>').join('') + '</ul></article></div><p class="demo-disclaimer">Все 10 карточек созданы для тестирования интерфейса REZO MARKET. Это не подтверждённые предложения о продаже.</p>';
    setAppContent(section);
  }
};

const renderCart = async () => {
  const cartLoaded = await refreshCart();
  setPageTitle('Корзина');
  addAnalytics({ eventType: 'cart_view', source: 'frontend' });
  if (!cartLoaded) {
    const unavailable = renderEmptyState('Корзина временно недоступна', 'Не удалось загрузить сохранённую корзину. Товары не удалены. Проверьте соединение и повторите попытку.', null, null);
    const retry = document.createElement('button');
    retry.className = 'button button-primary';
    retry.type = 'button';
    retry.textContent = 'Повторить загрузку';
    retry.addEventListener('click', () => renderCart());
    unavailable.querySelector('.empty-state-card')?.appendChild(retry);
    setAppContent(unavailable);
    return;
  }

  const cart = cartStore.getCart();
  const section = document.createElement('section');
  section.className = 'section';
  section.innerHTML = `
    <div class="section-heading">
      <span class="kicker">Корзина</span>
      <h2>Соберите заказ для подтверждения менеджером</h2>
      <p>В корзине пока нет оплаты — менеджер свяжется и подтвердит наличие.</p>
    </div>
    <div class="cart-grid">
      <div class="cart-items" data-cart-items></div>
      <aside class="cart-summary-card">
        <h3>Контакты для заказа</h3>
        <form class="checkout-form" data-order-form>
          <label>Имя<input name="customerName" type="text" placeholder="Ваше имя" autocomplete="name" minlength="2" maxlength="80" required /></label>
          <label>Телефон<input name="phone" type="tel" placeholder="+7 700 123 45 67" autocomplete="tel" inputmode="tel" minlength="8" maxlength="24" aria-describedby="checkout-phone-hint" required /><small id="checkout-phone-hint">От 8 до 15 цифр, можно с кодом страны.</small></label>
          <label>Email<input name="email" type="email" placeholder="name@example.com" autocomplete="email" maxlength="254" /></label>
          <label>Город<input name="city" type="text" placeholder="Начните вводить город" autocomplete="address-level2" list="kz-city-suggestions" minlength="2" maxlength="100" /><small>Начните вводить название, чтобы увидеть варианты. Можно указать другой город.</small></label>
          ${renderCitySuggestions()}
          <label>Адрес доставки<input name="address" type="text" placeholder="Улица, дом, квартира" autocomplete="street-address" minlength="5" maxlength="250" /></label>
          <label>Способ связи
            <select name="contactMethod">
              <option value="phone">Звонок</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
            </select>
          </label>
          <label>Способ получения
            <select name="deliveryMethod">
              <option value="pickup">Самовывоз</option>
              <option value="delivery">Доставка</option>
              <option value="manager">Уточнить у менеджера</option>
            </select>
          </label>
          <label>Комментарий<textarea name="comment" placeholder="Добавьте сведения, которые помогут нам обработать запрос" maxlength="1000" rows="3"></textarea></label>
          <label class="consent-option"><input name="marketingConsent" type="checkbox" /> Согласен получать полезные напоминания о сохранённой корзине и повторных покупках. Отказаться можно в личном кабинете.</label>
          <button class="button button-secondary" type="button" data-save-cart-recovery>Сохранить корзину и напомнить позже</button>
          <p class="form-note">Для сохранения напоминания войдите в личный кабинет и подтвердите телефон.</p>
          <div class="checkout-totals" aria-label="Итого заказа">
            <div>
              <span>Количество</span>
              <strong>${formatItemsCount(cart.itemCount)}</strong>
            </div>
            <div>
              <span>Итого к подтверждению</span>
              <strong>${formatPrice(cart.totalAmount)}</strong>
            </div>
          </div>
          <button class="button button-primary" type="submit">Оформить заказ без оплаты</button>
          <p class="form-note">Менеджер подтвердит наличие и стоимость перед оплатой.</p>
        </form>
      </aside>
    </div>
  `;

  setAppContent(section);

  const itemsContainer = section.querySelector('[data-cart-items]');
  if (!cart.items.length) {
    const emptyCart = document.createElement('div');
    emptyCart.className = 'empty-state cart-empty-state';
    emptyCart.innerHTML = `
      <div class="empty-state-card">
        <p class="eyebrow">Корзина пуста</p>
        <h2>Добавьте товар из каталога</h2>
        <p>Если нужна дополнительная информация, отправьте запрос — менеджер поможет с выбором.</p>
        <div class="empty-state-actions">
          <a data-link href="${getRouteHref('/catalog')}" class="button button-primary">Перейти в каталог</a>
          <a data-link href="${getRouteHref('/selection')}" class="button button-secondary">Помочь с выбором</a>
        </div>
      </div>
    `;
    itemsContainer.appendChild(emptyCart);
  } else {
    cart.items.forEach((item) => {
      const itemCard = document.createElement('article');
      itemCard.className = 'cart-item';
      itemCard.innerHTML = `
        <div class="cart-item-info">
          <div class="cart-item-image" role="img" aria-label="Фото товара: ${escapeHtml(item.title)}" style="background-image:${escapeHtml(cssUrl(getImageUrl(item.image, 'Фото', 160, 120)))}"></div>
          <div>
            <h4>${escapeHtml(item.title)}</h4>
            <p>${escapeHtml(item.sku)}</p>
            <p>${formatPrice(item.price)} × ${Number(item.quantity) || 0} = ${formatPrice(item.subtotal)}</p>
          </div>
        </div>
        <div class="cart-item-actions">
          <div class="cart-item-controls" aria-label="Количество товара">
            <button class="button button-sm button-ghost quantity-button" data-action="decrease" data-id="${escapeHtml(item.id)}" aria-label="Уменьшить количество">-</button>
            <span class="cart-item-quantity">${Number(item.quantity) || 0}</span>
            <button class="button button-sm button-ghost quantity-button" data-action="increase" data-id="${escapeHtml(item.id)}" aria-label="Увеличить количество">+</button>
          </div>
          <button class="button button-sm cart-remove-button" data-action="remove" data-id="${escapeHtml(item.id)}">Удалить</button>
        </div>
      `;
      itemsContainer.appendChild(itemCard);
    });

    itemsContainer.addEventListener('click', async (event) => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const action = button.dataset.action;
      const itemId = button.dataset.id;
      const item = cart.items.find((entry) => entry.id === itemId);
      if (!item || !['decrease', 'increase', 'remove'].includes(action)) return;
      if (action === 'decrease' && item.quantity <= 1) return;

      button.disabled = true;
      try {
        if (action === 'decrease') await cartStore.updateItem(itemId, item.quantity - 1);
        if (action === 'increase') await cartStore.updateItem(itemId, item.quantity + 1);
        if (action === 'remove') await cartStore.removeItem(itemId);
        const loaded = await refreshCart();
        if (!loaded) {
          showToast('Не удалось обновить корзину. Повторите попытку.', 'error');
          button.disabled = false;
          return;
        }
        await renderCart();
      } catch (error) {
        button.disabled = false;
        showToast(error.message || 'Не удалось обновить корзину', 'error');
      }
    });
  }

  section.querySelector('[data-save-cart-recovery]')?.addEventListener('click', async () => {
    const form=section.querySelector('[data-order-form]');
    const phone=String(new FormData(form).get('phone')||'').trim();
    const consent=form.elements.marketingConsent?.checked===true;
    const token=readLocalStorage('rezo_market_account_token');
    if (!consent) { showToast('Отметьте согласие на напоминания','error'); return; }
    if (!token) { showToast('Сначала подтвердите телефон в личном кабинете','error'); return; }
    try {
      const result=await api.saveCartRecoveryContact({sessionId:cartStore.getSessionId(),consent:true},token);
      showToast(result.message || 'Корзина сохранена');
    } catch(error) {
      showToast(error.message || 'Не удалось сохранить корзину','error');
    }
  });

  const orderForm = section.querySelector('[data-order-form]');
  bindPhoneValidation(orderForm);
  orderForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitButton = orderForm.querySelector('button[type="submit"]');
    if (submitButton?.disabled || !orderForm.reportValidity()) return;
    if (!cart.items.length) return;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Отправляем заказ…';
    }
    const form = event.target;
    const formData = new FormData(form);
    const payload = {
      sessionId: cartStore.getSessionId(),
      customerName: formData.get('customerName'),
      phone: formData.get('phone'),
      email: formData.get('email'),
      city: formData.get('city'),
      address: formData.get('address'),
      contactMethod: formData.get('contactMethod'),
      deliveryMethod: formData.get('deliveryMethod'),
      comment: formData.get('comment'),
      marketingConsent: formData.get('marketingConsent') === 'on',
      items: cart.items.map((item) => ({
        productId: item.productId,
        title: item.title,
        sku: item.sku,
        price: item.price,
        quantity: item.quantity,
      })),
      totalAmount: cart.totalAmount,
      source: 'shop',
      sourcePage: '/cart',
    };

    try {
      const response = await api.submitOrder(payload);
      addAnalytics({ eventType: 'order_created', orderId: response.order.id, source: 'frontend' });
      cartStore.setCart({ items: [], totalAmount: 0, itemCount: 0 });
      state.currentCart = cartStore.getCart();
      setAppContent(renderOrderSuccess(response.order));
      updateCartBadge();
    } catch (error) {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Оформить заказ без оплаты';
      }
      showToast(error.message || 'Не удалось оформить заказ. Проверьте соединение и повторите попытку.', 'error');
    }
  });
};

const renderOrderSuccess = (order) => {
  const section = document.createElement('section');
  section.className = 'section success-panel';
  const commerceCode = order.vendureOrderCode ? ` Код заказа: ${escapeHtml(order.vendureOrderCode)}.` : '';
  section.innerHTML = `
    <div class="section-heading">
      <span class="kicker">Заказ оформлен</span>
      <h2>Спасибо! Менеджер подтвердит наличие и цену.</h2>
      <p>Мы получили заказ №${escapeHtml(order.id)}.${commerceCode} Ожидайте звонка или сообщение в выбранный канал.</p>
    </div>
    <div class="success-actions">
      <a class="button button-primary" href="/account" data-link>Мои заказы</a>
      <a class="button button-secondary" href="/selection" data-link>Связаться с менеджером</a>
      <a class="button button-ghost" data-link href="${getRouteHref('/catalog')}">Продолжить покупки</a>
    </div>
  `;
  return section;
};


const renderAccount = async () => {
  setPageTitle('Мои заказы — REZO MARKET');
  const token = readLocalStorage('rezo_market_account_token');
  const section = document.createElement('section');
  section.className = 'section';
  section.innerHTML = `
    <div class="section-heading"><span class="kicker">Личный кабинет</span><h1>Мои заказы</h1><p>История заказов, статусы и повторные покупки.</p></div>
    <div class="page-panel" style="padding:20px;margin-bottom:18px">
      <h2>Подтвердить номер телефона</h2>
      <p>Подтвердите номер, указанный при заказе, чтобы объединить все ваши заказы в личном кабинете. Код действует 5 минут.</p>
      <form data-otp-request style="display:flex;gap:10px;flex-wrap:wrap">
        <input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="+7 700 000 00 00" minlength="8" maxlength="24" required style="flex:1;min-width:200px" />
        <button class="button button-secondary" type="submit">Получить код</button>
      </form>
      <form data-otp-verify hidden style="margin-top:12px">
        <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6-значный код" required style="flex:1;min-width:160px" />
        <button class="button button-primary" type="submit">Подтвердить</button>
      </form>
      <p data-otp-message role="status" aria-live="polite"></p>
    </div>
    <div data-account-content class="page-panel">Загружаем заказы...</div>
  `;
  setAppContent(section);
  const target = section.querySelector('[data-account-content]');
  const requestForm = section.querySelector('[data-otp-request]');
  const verifyForm = section.querySelector('[data-otp-verify]');
  const otpMessage = section.querySelector('[data-otp-message]');
  let pendingPhone = '';

  bindPhoneValidation(requestForm);
  requestForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!requestForm.reportValidity()) return;
    const button = requestForm.querySelector('button[type="submit"]');
    pendingPhone = requestForm.phone.value.trim();
    button.disabled = true;
    otpMessage.textContent = 'Отправляем код...';
    try {
      const result = await api.requestAccountOtp(pendingPhone);
      verifyForm.hidden = false;
      otpMessage.textContent = result.message || 'Если номер связан с заказами, код будет отправлен.';
      verifyForm.code.focus();
    } catch (error) {
      otpMessage.textContent = error.message || 'Не удалось отправить код.';
    } finally {
      button.disabled = false;
    }
  });

  verifyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = verifyForm.querySelector('button[type="submit"]');
    button.disabled = true;
    otpMessage.textContent = 'Проверяем код...';
    try {
      const result = await api.verifyAccountOtp(pendingPhone, verifyForm.code.value.trim());
      if (!writeLocalStorage('rezo_market_account_token', result.customerAccessToken)) {
        otpMessage.textContent = 'Код подтверждён, но браузер не сохраняет вход. Разрешите хранилище и войдите повторно.';
        return;
      }
      renderAccount();
    } catch (error) {
      otpMessage.textContent = error.message || 'Код неверный или истёк.';
    } finally {
      button.disabled = false;
    }
  });

  if (!token) {
    target.innerHTML = '<h2>Войдите в личный кабинет</h2><p>Укажите номер телефона, который вы использовали при оформлении заказа.</p><a class="button button-ghost" data-link href="/catalog">Открыть каталог</a>';
    return;
  }
  try {
    const response = await api.fetchAccountOrders(token);
    let profile = {addresses:[],favorites:[]};
    let profileVerified = false;
    try { profile = await api.fetchAccountProfile(token); profileVerified = true; } catch { /* Order-scoped checkout tokens cannot access customer-wide profile data. */ }
    const rows = (response.orders || []).map(order => `
      <article class="glass-card" style="padding:20px;margin:12px 0">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><strong>Заказ №${escapeHtml(order.id)}</strong><span>${escapeHtml(order.status)}</span></div>
        <p>${new Date(order.createdAt).toLocaleString('ru-RU')} · ${formatPrice(order.totalAmount)}</p>
        <ul>${order.items.map(item => `<li>${escapeHtml(item.title)} × ${Number(item.quantity) || 0}</li>`).join('')}</ul>
        <button class="button button-secondary" type="button" data-reorder="${escapeHtml(order.id)}">Повторить заказ</button>
      </article>`).join('');
    const addresses = (profile.addresses || []).map(address => `
      <article class="glass-card" style="padding:12px;margin:8px 0">
        <strong>${escapeHtml(address.label)} ${address.is_default ? '· Основной' : ''}</strong>
        <p>${escapeHtml(address.recipient_name)} · ${escapeHtml(address.phone)}<br>${escapeHtml(address.city)}, ${escapeHtml(address.address)}</p>
        <button class="button button-ghost" type="button" data-address-remove="${escapeHtml(address.id)}">Удалить адрес</button>
      </article>`).join('');
    const favorites = (profile.favorites || []).map(item => `
      <article class="glass-card" style="padding:12px;margin:8px 0">
        <strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.sku || item.slug || '')}</p>
        <button class="button button-ghost" type="button" data-favorite-remove="${escapeHtml(item.id)}">Убрать из избранного</button>
      </article>`).join('');
    target.innerHTML = `
      <p>Здравствуйте, ${escapeHtml(response.customer?.name || '')}.</p>
      ${profileVerified ? `<section class="page-panel" style="padding:12px;margin:12px 0"><strong>Коммуникации</strong><p>${profile.customer?.marketing_consent ? 'Вы согласились получать напоминания о корзине и повторных покупках.' : 'Маркетинговые напоминания отключены.'}</p>${profile.customer?.marketing_consent ? '<button class="button button-ghost" type="button" data-marketing-unsubscribe>Отписаться от напоминаний</button>' : ''}</section>` : ''}
      <h2>Заказы</h2>${rows || '<p>Заказов пока нет.</p>'}
      <h2>Адреса доставки</h2>${profileVerified ? (addresses || '<p>Сохранённых адресов пока нет.</p>') : '<p>Подтвердите телефон выше, чтобы управлять адресами и избранным.</p>'}
      ${profileVerified ? `<form data-address-form class="page-panel" style="padding:16px;margin:12px 0">
        <h3>Добавить адрес</h3>
        <input name="label" placeholder="Название, например Дом" maxlength="80" />
        <input name="recipientName" type="text" autocomplete="name" placeholder="Получатель" minlength="2" required maxlength="80" />
        <input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="Телефон" minlength="8" required maxlength="24" />
        <input name="city" type="text" autocomplete="address-level2" list="kz-city-suggestions" placeholder="Начните вводить город" minlength="2" required maxlength="100" />
        ${renderCitySuggestions()}
        <input name="address" type="text" autocomplete="street-address" placeholder="Улица, дом, квартира" minlength="5" required maxlength="250" />
        <label><input name="isDefault" type="checkbox" /> Сделать основным</label>
        <button class="button button-secondary" type="submit">Сохранить адрес</button>
      </form>` : ''}
      <h2>Избранное</h2>${profileVerified ? (favorites || '<p>Избранных товаров пока нет.</p>') : '<p>Доступно после подтверждения телефона.</p>'}
      <button class="button button-ghost" type="button" data-account-logout>Выйти из кабинета на этом устройстве</button>`;
    target.querySelectorAll('[data-reorder]').forEach(button=>button.addEventListener('click',async()=>{
      const order=(response.orders||[]).find(item=>item.id===button.dataset.reorder);
      if(!order)return;
      const added = [];
      const skipped = [];
      for (const item of order.items || []) {
        const productKey = item.productId || item.slug || item.sku;
        if (!productKey) { skipped.push(item.title || 'Товар без идентификатора'); continue; }
        try {
          await cartStore.addToCart(productKey, item.quantity);
          added.push(item.title || productKey);
        } catch {
          skipped.push(item.title || productKey);
        }
      }
      if (added.length) {
        showToast(skipped.length ? `Добавлено: ${added.length}. Недоступно: ${skipped.length}.` : 'Товары добавлены в корзину');
        navigate('/cart');
      } else {
        showToast('Товары из заказа больше недоступны. Обратитесь к менеджеру.', 'error');
      }
    }));
    target.querySelectorAll('[data-address-remove]').forEach(button=>button.addEventListener('click',async()=>{
      try { await api.deleteAccountAddress(button.dataset.addressRemove,token); renderAccount(); }
      catch(error) { showToast(error.message || 'Не удалось удалить адрес','error'); }
    }));
    target.querySelectorAll('[data-favorite-remove]').forEach(button=>button.addEventListener('click',async()=>{
      try { await api.removeAccountFavorite(button.dataset.favoriteRemove,token); renderAccount(); }
      catch(error) { showToast(error.message || 'Не удалось удалить товар','error'); }
    }));
    const addressForm = target.querySelector('[data-address-form]');
    if (addressForm) bindPhoneValidation(addressForm);
    addressForm?.addEventListener('submit',async(event)=>{
      event.preventDefault();
      if (!addressForm.reportValidity()) return;
      const form=event.currentTarget;
      const data=new FormData(form);
      const payload=Object.fromEntries(data.entries());
      payload.isDefault=form.isDefault.checked;
      try { await api.saveAccountAddress(payload,token); showToast('Адрес сохранён'); renderAccount(); }
      catch(error) { showToast(error.message || 'Не удалось сохранить адрес','error'); }
    });
    target.querySelector('[data-marketing-unsubscribe]')?.addEventListener('click',async()=>{
      if(!window.confirm('Отключить маркетинговые напоминания?')) return;
      try { await api.unsubscribeAccountMarketing(token); showToast('Маркетинговые напоминания отключены'); renderAccount(); }
      catch(error) { showToast(error.message || 'Не удалось изменить настройки','error'); }
    });
    target.querySelector('[data-account-logout]')?.addEventListener('click', () => { removeLocalStorage('rezo_market_account_token'); renderAccount(); });
  } catch (error) {
    target.innerHTML = `<h2>Не удалось загрузить историю</h2><p>${escapeHtml(error.message)}</p><p>Восстановите доступ через подтверждение номера телефона выше.</p>`;
  }
};

const renderSearch = async () => {
  const query = getQueryParams();
  const searchTerm = query.q || '';
  setPageTitle(searchTerm ? `Поиск: ${searchTerm}` : 'Поиск товаров', 'Поиск товаров в REZO MARKET по названию и категории.');
  addAnalytics({ eventType: 'search_used', searchQuery: searchTerm, source: 'frontend' });

  const page = document.createElement('div');
  page.innerHTML = `
    <section class="section">
      <div class="section-heading">
        <span class="kicker">Поиск</span>
        <h2>Найдите товар по названию или категории</h2>
      </div>
      <form class="search-form" data-search-form role="search">
        <input name="q" type="search" aria-label="Поиск по названию, бренду или ключевому слову" placeholder="Введите название, бренд или ключевое слово" value="${escapeHtml(searchTerm)}" />
        <button class="button button-primary" type="submit">Искать</button>
      </form>
      <div class="grid grid-4" data-search-grid></div>
    </section>
  `;
  setAppContent(page);

  const grid = page.querySelector('[data-search-grid]');
  page.querySelector('[data-search-form]').addEventListener('submit', (event) => {
    event.preventDefault();
    const value = event.target.q.value.trim();
    navigate(buildUrl('/search', { q: value }));
  });

  if (!searchTerm) {
    grid.appendChild(renderEmptyState('Начните поиск', 'Введите название товара, бренд или категорию.', 'Перейти в каталог', '/catalog'));
    return;
  }

  grid.appendChild(renderLoading('Ищем товары...'));
  const demoItems = (!IS_DEMO_MODE || state.hasRealCatalogProducts) ? [] : DEMO_PRODUCTS.filter(product =>
    [product.title, product.subtitle, product.categoryTitle, product.sku, product.description]
      .join(' ').toLowerCase().includes(searchTerm.toLowerCase())
  );
  try {
    const response = await api.fetchProducts({ search: searchTerm, limit: 24 });
    grid.innerHTML = '';
    const apiItems = (response.items || []).filter(product => !isDemoProduct(product));
    const visibleItems = [...apiItems, ...demoItems];
    if (!visibleItems.length) {
      grid.appendChild(renderEmptyState('Мы ничего не нашли', 'Попробуйте другой запрос или напишите менеджеру - подберем аналог.', 'Написать менеджеру', '/selection'));
    } else {
      visibleItems.forEach((product) => grid.appendChild(renderProductCard(product)));
    }
  } catch (error) {
    grid.innerHTML = '';
    if (IS_DEMO_MODE && demoItems.length) {
      const notice = document.createElement('p');
      notice.className = 'search-offline-note';
      notice.setAttribute('role', 'status');
      notice.textContent = 'Сервер временно недоступен. Показаны демонстрационные товары.';
      grid.appendChild(notice);
      demoItems.forEach(product => grid.appendChild(renderProductCard(product)));
    } else {
      grid.appendChild(renderEmptyState('Поиск временно недоступен', 'Не удалось подключиться к каталогу. Проверьте соединение и попробуйте снова.', 'Повторить поиск', `/search?q=${encodeURIComponent(searchTerm)}`));
    }
  }
};

const renderAssistant = () => {
  setPageTitle('AI-помощник');
  addAnalytics({ eventType: 'assistant_opened', source: 'frontend' });

  const messages = [
    { role: 'assistant', text: 'Опишите, что ищете, — проверю каталог и подскажу, как быстрее найти нужный товар.' },
  ];

  const section = document.createElement('section');
  section.className = 'section assistant-section';
  section.innerHTML = `
    <div class="section-heading">
      <span class="kicker">AI-помощник</span>
      <h2>Помощь с выбором товара</h2>
    </div>
    <div class="assistant-panel">
      <div class="assistant-messages" data-assistant-messages></div>
      <div class="assistant-actions">
        <button class="button button-secondary" data-suggestion="Помогите выбрать товар">Помогите выбрать товар</button>
        <button class="button button-secondary" data-suggestion="Найти товар по параметрам">Найти товар по параметрам</button>
        <button class="button button-secondary" data-suggestion="Найти аналог">Найти аналог</button>
      </div>
      <form class="assistant-form" data-assistant-form>
        <input name="question" type="text" aria-label="Опишите задачу для AI-помощника" placeholder="Опишите вашу задачу" autocomplete="off" required />
        <button class="button button-primary" type="submit">Спросить AI</button>
      </form>
      <div class="assistant-status" data-assistant-status>AI подключается через Gemini или OpenAI, при отсутствии ключа работает локальная подсказка.</div>
      <div class="assistant-footer">
        <a class="button button-ghost" href="/selection" data-link>Передать менеджеру</a>
      </div>
    </div>
  `;

  const messagesContainer = section.querySelector('[data-assistant-messages]');
  const form = section.querySelector('[data-assistant-form]');
  const status = section.querySelector('[data-assistant-status]');

  const renderMessages = () => {
    messagesContainer.innerHTML = messages.map((item) => `
      <div class="assistant-message ${item.role === 'user' ? 'user' : 'assistant'}">
        <div class="assistant-bubble">
          <p>${formatMessageText(item.text)}</p>
          ${item.meta ? `<span>${escapeHtml(item.meta)}</span>` : ''}
        </div>
      </div>
    `).join('');
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  };

  const sendQuestion = async (question) => {
    if (!question) return;
    const submitButton = form.querySelector('button[type="submit"]');
    form.classList.add('is-loading');
    submitButton.disabled = true;
    messages.push({ role: 'user', text: question });
    renderMessages();
    addAnalytics({ eventType: 'assistant_message_sent', source: 'frontend', meta: { question } });
    messages.push({ role: 'assistant', text: 'Проверяю каталог и подключаю AI...' });
    renderMessages();

    try {
      const response = await api.askShopAssistant(question);
      messages.pop();
      const providerTitle = response.provider === 'gemini'
        ? 'Gemini'
        : response.provider === 'openai'
          ? 'OpenAI'
          : 'Локальный режим';
      messages.push({ role: 'assistant', text: response.answer, meta: `${providerTitle}${response.model ? ` · ${response.model}` : ''}` });
      status.textContent = response.provider === 'local'
        ? 'AI-ключ не найден: показана локальная подсказка по каталогу.'
        : `Ответ сформирован через ${providerTitle}. Наличие и детали заказа подтверждает менеджер.`;
      renderMessages();
    } catch (error) {
      messages.pop();
      messages.push({ role: 'assistant', text: 'Не удалось получить ответ. Попробуйте позже или напишите менеджеру.' });
      status.textContent = 'AI временно недоступен. Можно передать запрос менеджеру.';
      renderMessages();
    } finally {
      form.classList.remove('is-loading');
      submitButton.disabled = false;
    }
  };

  section.querySelectorAll('[data-suggestion]').forEach((button) => {
    button.addEventListener('click', async () => {
      await sendQuestion(button.dataset.suggestion);
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = event.target.question.value.trim();
    if (!value) return;
    event.target.question.value = '';
    await sendQuestion(value);
  });

  setAppContent(section);
  renderMessages();
};

const renderSelection = () => {
  setPageTitle('Помощь с выбором');
  addAnalytics({ eventType: 'selection_form_viewed', source: 'frontend', meta: { formVariant: 'B' } });

  const section = document.createElement('section');
  section.className = 'section selection-page';
  section.innerHTML = `
    <div class="section-heading selection-heading">
      <span class="kicker">Помощь с выбором</span>
      <h2>Не нашли нужный товар?</h2>
      <p>Оставьте контакты и коротко опишите запрос. Менеджер поможет найти товар и уточнить характеристики.</p>
      <div class="selection-benefits" aria-label="Как работает подбор">
        <span>Без оплаты</span>
        <span>Ответ менеджера</span>
        <span>Помощь с аналогами</span>
      </div>
    </div>
    <form class="selection-form selection-form-card" data-selection-form novalidate>
      <div class="selection-form-intro">
        <strong>Заявка на подбор</strong>
        <span>Обязательные поля отмечены *</span>
      </div>
      <div class="selection-fields">
        <label class="selection-field">
          <span>Как к вам обращаться <i>*</i></span>
          <input name="name" type="text" placeholder="Ваше имя" autocomplete="name" minlength="2" maxlength="80" required />
        </label>
        <label class="selection-field">
          <span>Номер телефона <i>*</i></span>
          <input name="phone" type="tel" placeholder="+7 700 123 45 67" autocomplete="tel" inputmode="tel" minlength="8" maxlength="24" required />
          <small>Свяжемся по этому номеру, чтобы уточнить детали.</small>
        </label>
        <label class="selection-field">
          <span>Категория товара</span>
          <input name="applianceModel" type="text" placeholder="Например: товары для дома, электроника" maxlength="200" />
        </label>
        <label class="selection-field">
          <span>Название, бренд или артикул</span>
          <input name="partSize" type="text" placeholder="Что уже известно о товаре?" maxlength="200" />
        </label>
        <label class="selection-field selection-field-wide">
          <span>Что именно вы ищете? <i>*</i></span>
          <textarea name="message" placeholder="Например: нужна настольная лампа с регулировкой яркости, желательно до 15 000 ₸" rows="4" maxlength="2000" required></textarea>
          <small>Можно указать назначение, желаемую цену, размер или важные характеристики.</small>
        </label>
        <label class="selection-field selection-field-wide">
          <span>Дополнительный комментарий</span>
          <textarea name="comment" placeholder="Ссылки, цвет, модель или другие пожелания" rows="2" maxlength="1000"></textarea>
        </label>
      </div>
      <div class="selection-submit-row">
        <button class="button button-primary" type="submit">Отправить заявку</button>
        <p class="form-note">Контактные данные нужны, чтобы менеджер мог ответить на вашу заявку.</p>
      </div>
      <p class="selection-form-status" data-selection-status role="status" aria-live="polite"></p>
    </form>
  `;

  const form = section.querySelector('[data-selection-form]');
  const submitButton = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[data-selection-status]');
  bindPhoneValidation(form);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.dataset.submitting === 'true') return;
    if (!form.reportValidity()) return;

    const formData = new FormData(form);
    const payload = {
      name: String(formData.get('name') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      applianceModel: String(formData.get('applianceModel') || '').trim(),
      partSize: String(formData.get('partSize') || '').trim(),
      message: String(formData.get('message') || '').trim(),
      comment: String(formData.get('comment') || '').trim(),
    };

    form.dataset.submitting = 'true';
    submitButton.disabled = true;
    submitButton.textContent = 'Отправляем…';
    status.textContent = '';
    status.classList.remove('is-error');

    try {
      await api.submitSelectionRequest(payload);
      addAnalytics({ eventType: 'selection_form_submitted', source: 'frontend', meta: { formVariant: 'B' } });
      setAppContent(renderSelectionSuccess());
    } catch (error) {
      status.textContent = error.message || 'Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз.';
      status.classList.add('is-error');
      form.dataset.submitting = 'false';
      submitButton.disabled = false;
      submitButton.textContent = 'Повторить отправку';
    }
  });

  setAppContent(section);
};

const renderSelectionSuccess = () => {
  const section = document.createElement('section');
  section.className = 'section success-panel';
  section.innerHTML = `
    <div class="section-heading">
      <span class="kicker">Запрос принят</span>
      <h2>Мы передали задачу менеджеру</h2>
      <p>Ожидайте сообщение или звонок в ближайшее время. Если нужно, напишите менеджеру сразу.</p>
    </div>
    <div class="success-actions">
      <a class="button button-primary" href="/contacts" data-link>Контакты магазина</a>
      <a class="button button-secondary" data-link href="${getRouteHref('/catalog')}">Перейти в каталог</a>
    </div>
  `;
  return section;
};

const renderContacts = () => {
  setPageTitle('О нас — REZO MARKET');
  const section = document.createElement('section');
  section.className = 'section rezo-about-page';
  section.innerHTML = '<div class="rezo-about-hero"><span class="kicker">О REZO MARKET</span><h1>Покупки, которые начинаются с удобного выбора.</h1><p>REZO MARKET — онлайн-витрина товаров разных категорий. Мы собираем ассортимент в одном каталоге, чтобы вам было проще находить нужное, знакомиться с характеристиками и переходить к покупке.</p></div><div class="grid grid-3 rezo-about-values"><article class="feature-card glass-card"><span class="feature-index">01</span><h3>Разнообразный каталог</h3><p>Товары для дома, ухода, интерьера, одежды и других повседневных задач. Ассортимент постепенно расширяется.</p></article><article class="feature-card glass-card"><span class="feature-index">02</span><h3>Удобный поиск</h3><p>Ищите по названию, категории, бренду и характеристикам, чтобы быстрее найти подходящий вариант.</p></article><article class="feature-card glass-card"><span class="feature-index">03</span><h3>Покупка на площадке</h3><p>Карточки могут вести на предложения REZO MARKET на Kaspi и других торговых площадках. Актуальные цену, наличие и доставку проверяйте перед покупкой.</p></article></div><div class="rezo-about-info"><div><span class="kicker">Адрес</span><h2 data-store-address>Алматы, Казахстан</h2><p data-store-hours>Онлайн-магазин. График работы уточняйте у менеджера.</p></div><div><span class="kicker">Контакты</span><h2 data-store-phone>Связь с менеджером</h2><p data-store-email></p><p data-store-messengers></p><a class="button button-secondary" data-link href="/selection">Связаться с нами</a></div></div><div class="rezo-about-bottom"><div><span class="kicker">REZO MARKET</span><h2>Выбирайте то, что нужно именно сейчас.</h2></div><a class="button button-primary" data-link href="/catalog">Перейти в каталог ↗</a></div>';
  setAppContent(section);
  api.fetchStoreSettings().then(({ settings }) => {
    if (!settings) return;
    const setText = (selector, value) => {
      const node = section.querySelector(selector);
      if (node && value) node.textContent = value;
    };
    setText('[data-store-address]', settings.address);
    setText('[data-store-hours]', settings.working_hours);
    setText('[data-store-phone]', settings.phone);
    setText('[data-store-email]', settings.email);
    const messengers = [settings.whatsapp && `WhatsApp: ${settings.whatsapp}`, settings.telegram && `Telegram: ${settings.telegram}`].filter(Boolean).join(' · ');
    setText('[data-store-messengers]', messengers);
    if (settings.company_name) setPageTitle(`О нас — ${settings.company_name}`);
  }).catch(error => console.warn('[shop.settings.public_error]', error.message));
};
const renderHowToOrder = () => {
  setPageTitle('Как заказать — REZO MARKET');
  const section = document.createElement('section');
  section.className = 'section';
  section.innerHTML = `<div class="section-heading"><span class="kicker">Как заказать</span><h1>От поиска до заказа</h1><p>Если не нашли нужный товар, отправьте запрос менеджеру.</p></div><div class="grid grid-3 steps-grid"><article class="step-card glass-card"><strong>01</strong><h3>Найдите товар</h3><p>Найдите товар через каталог или поиск по названию и характеристикам.</p></article><article class="step-card glass-card"><strong>02</strong><h3>Уточните информацию</h3><p>Сравните характеристики или задайте вопрос менеджеру.</p></article><article class="step-card glass-card"><strong>03</strong><h3>Оформите заказ</h3><p>Менеджер подтвердит наличие, стоимость и способ получения.</p></article></div><div class="section-footer"><a class="button button-primary" data-link href="${getRouteHref('/catalog')}">Перейти в каталог</a></div>`;
  setAppContent(section);
};

const renderOffer = () => {
  setPageTitle('Условия заказа — REZO MARKET');
  const section = document.createElement('section');
  section.className = 'section legal-page';
  section.innerHTML = `<div class="section-heading"><span class="kicker">Информация покупателю</span><h1>Условия заказа</h1><p>Перед подтверждением заказа менеджер уточняет наличие, стоимость и способ получения.</p></div><div class="legal-content"><article><h3>1. Подбор товара</h3><p>Проверьте описание и характеристики товара. Если есть вопросы, свяжитесь с нами.</p></article><article><h3>2. Наличие и стоимость</h3><p>Окончательные наличие и цена подтверждаются менеджером перед оформлением заказа.</p></article><article><h3>3. Оплата и получение</h3><p>Доступные способы оплаты, доставки или самовывоза согласовываются при подтверждении заказа.</p></article><article><h3>4. Возврат и обмен</h3><p>Условия возврата и обмена согласовываются с продавцом и применяются в соответствии с законодательством Республики Казахстан.</p></article></div><div class="section-footer"><a class="button button-primary" data-link href="${getRouteHref('/selection')}">Связаться с нами</a></div>`;
  setAppContent(section);
};

const renderDelivery = () => {
  setPageTitle('Доставка — REZO MARKET', 'Информация о способах и условиях получения товаров REZO MARKET в Алматы и других городах Казахстана.');
  const section = document.createElement('section'); section.className = 'section legal-page';
  section.innerHTML = `<div class="section-heading"><span class="kicker">Покупателям</span><h1>Доставка</h1><p>Способ и стоимость получения зависят от конкретного товара и продавца.</p></div><div class="legal-content"><article><h3>Покупка через Kaspi</h3><p>Доступные варианты доставки, сроки и стоимость показываются на странице товара в Kaspi перед оформлением заказа.</p></article><article><h3>Заказ через REZO MARKET</h3><p>Менеджер отдельно подтвердит наличие, адрес, сроки и стоимость доставки до оплаты.</p></article><article><h3>Самовывоз</h3><p>Возможность самовывоза и точку получения необходимо согласовать с менеджером до поездки.</p></article><article><h3>География</h3><p>Доступность доставки в конкретный город подтверждается при оформлении заказа.</p></article></div><div class="section-footer"><a class="button button-primary" data-link href="/selection">Уточнить доставку</a></div>`;
  setAppContent(section);
};

const renderPayment = () => {
  setPageTitle('Оплата — REZO MARKET', 'Способы оплаты товаров REZO MARKET и покупки через Kaspi.');
  const section = document.createElement('section'); section.className = 'section legal-page';
  section.innerHTML = `<div class="section-heading"><span class="kicker">Покупателям</span><h1>Оплата</h1><p>Доступный способ оплаты зависит от канала покупки и подтверждается до оформления.</p></div><div class="legal-content"><article><h3>Покупка на Kaspi</h3><p>Оплата проводится на стороне Kaspi. Доступные способы оплаты и условия отображаются на площадке перед оформлением заказа.</p></article><article><h3>Заказ через REZO MARKET</h3><p>Менеджер сначала подтверждает состав заказа, цену и наличие. Реквизиты и доступный способ оплаты предоставляются после согласования.</p></article><article><h3>Безопасность</h3><p>Не переводите деньги по непроверенным реквизитам. Уточняйте детали оплаты только через подтверждённые каналы связи REZO MARKET.</p></article></div><div class="section-footer"><a class="button button-primary" data-link href="/selection">Задать вопрос по оплате</a></div>`;
  setAppContent(section);
};

const renderReturns = () => {
  setPageTitle('Возврат и обмен — REZO MARKET', 'Информация о возврате и обмене товаров, приобретённых через REZO MARKET или Kaspi.');
  const section = document.createElement('section'); section.className = 'section legal-page';
  section.innerHTML = `<div class="section-heading"><span class="kicker">Покупателям</span><h1>Возврат и обмен</h1><p>Порядок возврата зависит от продавца и площадки, на которой оформлена покупка.</p></div><div class="legal-content"><article><h3>Покупка через Kaspi</h3><p>Для заказа, оформленного на Kaspi, используйте процедуру возврата и обращения, указанную в приложении и правилах Kaspi для соответствующего продавца.</p></article><article><h3>Покупка через REZO MARKET</h3><p>Свяжитесь с нами и укажите номер заказа, товар и причину обращения. Мы подскажем дальнейшие действия и необходимые документы.</p></article><article><h3>Права покупателя</h3><p>Возврат и обмен осуществляются с учётом законодательства Республики Казахстан и применимых условий продажи. Конкретный порядок зависит от категории товара и обстоятельств покупки.</p></article></div><div class="section-footer"><a class="button button-primary" data-link href="/selection">Обратиться по возврату</a></div>`;
  setAppContent(section);
};

let notFoundFrame = 0;
let notFoundResizeObserver = null;

const renderNotFound = () => {
  setPageTitle('404 — Страница не найдена | REZO MARKET');
  if (notFoundFrame) cancelAnimationFrame(notFoundFrame);
  notFoundResizeObserver?.disconnect();
  const element = createElement(`
    <section class="notfound-page" aria-labelledby="notfound-title">
      <div class="notfound-noise" aria-hidden="true"></div>
      <div class="notfound-grid" aria-hidden="true"></div>
      <canvas class="notfound-canvas" aria-hidden="true"></canvas>
      <div class="notfound-topline"><a href="/" data-link class="notfound-brand"><span class="notfound-brand-mark">R</span> REZO <span>MARKET</span></a><span class="notfound-status"><i></i> МАРШРУТ НЕ НАЙДЕН</span></div>
      <div class="notfound-content">
        <div class="notfound-copy">
          <div class="notfound-eyebrow"><span></span> ПОХОЖЕ, МЫ СВЕРНУЛИ НЕ ТУДА</div>
          <h1 id="notfound-title">УПС<span class="notfound-dot">.</span><br><span class="notfound-outline">404</span></h1>
          <p class="notfound-lead">Эта страница затерялась в цифровом пространстве.</p>
          <p class="notfound-sub">Но нужные товары и хорошие находки всё ещё на месте. Давайте вернёмся.</p>
          <div class="notfound-actions">
            <a class="notfound-primary" href="/" data-link><span>На главную</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg></a>
            <a class="notfound-secondary" href="/catalog" data-link>Открыть каталог <span>↗</span></a>
          </div>
          <div class="notfound-hint"><span class="notfound-hint-icon">✳</span><span>ПОДСКАЗКА</span> Наведи курсор на орбиту и попробуй поймать сигнал</div>
        </div>
        <div class="notfound-visual" aria-label="Интерактивная анимация потерянного маршрута">
          <div class="notfound-orbit orbit-one"></div><div class="notfound-orbit orbit-two"></div><div class="notfound-orbit orbit-three"></div>
          <div class="notfound-cross cross-one">+</div><div class="notfound-cross cross-two">✳</div><div class="notfound-cross cross-three">+</div>
          <button class="notfound-core" type="button" aria-label="Перезапустить анимацию"><span class="notfound-core-ring"></span><span class="notfound-core-number">404</span><span class="notfound-core-caption">SIGNAL LOST</span><span class="notfound-core-pulse"></span></button>
          <div class="notfound-float float-a">ROUTE <b>UNKNOWN</b></div><div class="notfound-float float-b">LATENCY <b>∞</b></div>
          <div class="notfound-coordinates">43° 14' 00.0&quot; N<br>76° 56' 00.0&quot; E</div>
        </div>
      </div>
      <div class="notfound-bottom"><span>REZO MARKET · FIND YOUR WAY</span><span class="notfound-live"><i></i> СИСТЕМА РАБОТАЕТ</span></div>
    </section>`);
  setAppContent(element);

  const canvas = element.querySelector('.notfound-canvas');
  const ctx = canvas.getContext('2d');
  const visual = element.querySelector('.notfound-visual');
  const core = element.querySelector('.notfound-core');
  if (!ctx || !visual || !core) return;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let width = 0, height = 0, particles = [], pointer = { x: -1000, y: -1000 }, pulses = [], tick = 0;
  const resize = () => {
    const rect = element.getBoundingClientRect();
    width = rect.width; height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(100, Math.max(38, Math.round(width / 13)));
    particles = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width, y: Math.random() * height,
      vx: (Math.random() - .5) * .32, vy: (Math.random() - .5) * .32,
      r: Math.random() * 1.8 + .5, phase: Math.random() * Math.PI * 2,
      hue: i % 5 === 0 ? 190 : 220
    }));
  };
  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    tick += reducedMotion ? 0 : .006;
    const glow = ctx.createRadialGradient(width * .72, height * .48, 0, width * .72, height * .48, Math.min(width, height) * .62);
    glow.addColorStop(0, 'rgba(35,104,255,.12)'); glow.addColorStop(1, 'rgba(35,104,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
    particles.forEach((p, i) => {
      if (!reducedMotion) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;
      }
      const dx = pointer.x - p.x, dy = pointer.y - p.y, dist = Math.hypot(dx, dy);
      if (dist < 105 && dist > 0) { p.x -= dx / dist * (105 - dist) * .012; p.y -= dy / dist * (105 - dist) * .012; }
      const alpha = .28 + (Math.sin(tick * 2 + p.phase) + 1) * .22;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.hue === 190 ? `rgba(40,211,224,${alpha})` : `rgba(100,145,255,${alpha})`; ctx.fill();
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 92) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.strokeStyle = `rgba(75,132,255,${(1 - d / 92) * .14})`; ctx.lineWidth = .7; ctx.stroke(); }
      }
    });
    pulses = pulses.filter(p => p.life < 1);
    pulses.forEach(p => { p.life += .018; ctx.beginPath(); ctx.arc(p.x, p.y, 8 + p.life * 100, 0, Math.PI * 2); ctx.strokeStyle = `rgba(65,190,255,${(1 - p.life) * .65})`; ctx.lineWidth = 2 * (1 - p.life); ctx.stroke(); });
    if (!reducedMotion) notFoundFrame = requestAnimationFrame(draw);
  };
  const onPointerMove = event => {
    const rect = canvas.getBoundingClientRect(); pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const rx = (event.clientX / window.innerWidth - .5) * 10, ry = (event.clientY / window.innerHeight - .5) * -10;
    visual.style.setProperty('--tilt-x', `${ry}deg`); visual.style.setProperty('--tilt-y', `${rx}deg`);
  };
  const onPointerLeave = () => { pointer = { x: -1000, y: -1000 }; visual.style.setProperty('--tilt-x', '0deg'); visual.style.setProperty('--tilt-y', '0deg'); };
  const onPulse = event => {
    const rect = canvas.getBoundingClientRect(); pulses.push({ x: event.clientX - rect.left, y: event.clientY - rect.top, life: 0 });
    core.classList.remove('is-pinging'); void core.offsetWidth; core.classList.add('is-pinging');
    if (reducedMotion) draw();
  };
  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerleave', onPointerLeave);
  element.addEventListener('pointerdown', onPulse);
  core.addEventListener('click', onPulse);
  resize();
  notFoundResizeObserver = new ResizeObserver(resize);
  notFoundResizeObserver.observe(element);
  draw();
};

const parseImportCsv = (source) => {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i], next = source[i + 1];
    if (char === '"' && quoted && next === '"') { field += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(field); field = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') i += 1;
      row.push(field); field = '';
      if (row.some(value => String(value).trim())) rows.push(row);
      row = [];
    } else field += char;
  }
  if (field.length || row.length) { row.push(field); if (row.some(value => String(value).trim())) rows.push(row); }
  if (rows.length < 2) return [];
  const headers = rows.shift().map(value => value.replace(/^\uFEFF/, '').trim());
  return rows.map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
};

const adminRequest = async (path, options = {}) => {
  let devMode = false;
  let token = '';
  try {
    devMode = readSessionStorage('rezo_market_dev_mode') === 'enabled';
    token = readSessionStorage('rezo_market_admin_session') || '';
  } catch {
    throw new Error('Хранилище браузера недоступно. Разрешите его для входа в админ-панель.');
  }
  if (!devMode && !token) throw new Error('Войдите по логину и паролю или включите Dev Mode в тестовой среде');
  const result = await api.request(path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(devMode ? { 'x-admin-dev-mode': 'true' } : { 'x-admin-session': token }),
    },
  });
  if (result?.success === false) throw new Error(result.message || 'Ошибка запроса');
  return result;
};

const renderImportBatch = (batch) => {
  const counts = batch.counts || {};
  const rows = batch.rows || [];
  const body = document.querySelector('[data-import-result]');
  if (!body) return;
  body.innerHTML = `
    <div class="admin-card">
      <h3>Предпросмотр импорта · ${escapeHtml(batch.id)}</h3>
      <div class="grid grid-3">
        <div><strong>${Number(counts.total || 0)}</strong><p>Всего строк</p></div>
        <div><strong>${Number(counts.create || 0)}</strong><p>Новых</p></div>
        <div><strong>${Number(counts.update || 0)}</strong><p>Обновлений</p></div>
        <div><strong>${Number(counts.duplicate || 0)}</strong><p>Дубликатов</p></div>
        <div><strong>${Number(counts.invalid || 0)}</strong><p>Ошибок</p></div>
        <div><strong>${Number(counts.warnings || 0)}</strong><p>Предупреждений</p></div>
      </div>
      <div class="admin-import-table">
        <table><thead><tr><th>Строка</th><th>Товар</th><th>Категория</th><th>Цена</th><th>Действие</th><th>Проверка</th></tr></thead>
        <tbody>${rows.map(row => {
          const item = row.normalized_payload || {};
          const errors = [...(row.errors || []), ...(row.warnings || [])];
          return `<tr><td>${Number(row.row_number) || 0}</td><td>${escapeHtml(item.title || 'Без названия')}</td><td>${escapeHtml(item.categoryTitle || 'Не сопоставлена')}</td><td>${item.price != null ? formatPrice(item.price) : '—'}</td><td>${escapeHtml(row.action)}</td><td>${escapeHtml(errors.join(', ') || 'OK')}</td></tr>`;
        }).join('')}</tbody></table>
      </div>
      <div class="admin-actions">
        ${batch.status === 'preview' && Number(counts.create || 0) + Number(counts.update || 0) > 0 ? `<button class="button button-primary" type="button" data-import-approve="${escapeHtml(batch.id)}">Подтвердить публикацию</button>` : ''}
      </div>
    </div>
  `;
  body.querySelector('[data-import-approve]')?.addEventListener('click', async () => {
    if (!window.confirm('Опубликовать проверенные товары из этого импорта?')) return;
    try {
      const result = await adminRequest(`/api/admin/shop/imports/${encodeURIComponent(batch.id)}/approve`, { method: 'POST', body: JSON.stringify({ confirm: true }) });
      renderImportBatch(result.batch);
      const status = document.querySelector('[data-admin-status]');
      if (status) status.textContent = 'Импорт завершён. Проверьте количество опубликованных и пропущенных строк.';
      await loadImportHistory();
    } catch (error) {
      const status = document.querySelector('[data-admin-status]');
      if (status) status.textContent = error.message;
    }
  });
};

const loadImportHistory = async () => {
  const target = document.querySelector('[data-import-history]');
  if (!target) return;
  try {
    const result = await adminRequest('/api/admin/shop/imports?limit=20');
    target.innerHTML = (result.items || []).map(item => `
      <button class="admin-history-item" type="button" data-import-open="${escapeHtml(item.id)}">
        <span><strong>${escapeHtml(item.source_platform)}</strong><small>${new Date(item.created_at).toLocaleString('ru-RU')}</small></span>
        <span>${escapeHtml(item.status)} · ${Number(item.counts?.total || 0)} строк</span>
      </button>
    `).join('') || '<p>История импорта пока пуста.</p>';
    target.querySelectorAll('[data-import-open]').forEach(button => button.addEventListener('click', async () => {
      try {
        const detail = await adminRequest(`/api/admin/shop/imports/${encodeURIComponent(button.dataset.importOpen)}`);
        renderImportBatch(detail.batch);
      } catch (error) {
        const status = document.querySelector('[data-admin-status]');
        if (status) status.textContent = error.message;
      }
    }));
    return true;
  } catch (error) {
    target.textContent = error.message;
    return false;
  }
};


const resetAdminProductForm = () => {
  const form = document.querySelector('[data-admin-product-form]');
  if (!form) return;
  form.reset();
  form.querySelector('[data-product-id]').value = '';
  form.querySelector('[data-product-status]').value = 'draft';
  form.querySelector('[data-product-demo]').checked = false;
  form.querySelector('[data-product-active]').checked = true;
};

const renderAdminProductList = (items = []) => {
  const target = document.querySelector('[data-admin-products-list]');
  if (!target) return;
  target.innerHTML = items.map(item => `
    <div class="admin-history-item">
      <span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.sku || item.slug)} · ${escapeHtml(item.publicationStatus || 'published')}</small></span>
      <div class="admin-actions"><button class="button button-secondary" type="button" data-product-edit="${escapeHtml(item.id)}">Изменить</button><button class="button button-ghost" type="button" data-product-archive="${escapeHtml(item.id)}">В архив</button></div>
    </div>
  `).join('') || '<p>Товаров пока нет.</p>';
  target.querySelectorAll('[data-product-archive]').forEach(button => button.addEventListener('click', async () => {
    if (!window.confirm('Переместить товар в архив?')) return;
    try { await adminRequest(`/api/admin/shop/products/${encodeURIComponent(button.dataset.productArchive)}`, { method:'DELETE' }); await loadAdminCatalog(); }
    catch (error) { document.querySelector('[data-admin-status]').textContent = error.message; }
  }));
  target.querySelectorAll('[data-product-edit]').forEach(button => button.addEventListener('click', () => {
    const item = items.find(product => product.id === button.dataset.productEdit);
    if (!item) return;
    const form = document.querySelector('[data-admin-product-form]');
    form.querySelector('[data-product-id]').value = item.id;
    form.querySelector('[data-product-title]').value = item.title || '';
    form.querySelector('[data-product-slug]').value = item.slug || '';
    form.querySelector('[data-product-sku]').value = item.sku || '';
    form.querySelector('[data-product-category]').value = item.categoryId || '';
    form.querySelector('[data-product-brand]').value = item.brand || '';
    form.querySelector('[data-product-type]').value = item.productType || '';
    form.querySelector('[data-product-description]').value = item.description || '';
    form.querySelector('[data-product-size]').value = item.size || '';
    form.querySelector('[data-product-material]').value = item.material || '';
    form.querySelector('[data-product-inner-d]').value = item.innerD ?? '';
    form.querySelector('[data-product-outer-d]').value = item.outerD ?? '';
    form.querySelector('[data-product-height]').value = item.height ?? '';
    form.querySelector('[data-product-unit]').value = item.unit || 'шт';
    form.querySelector('[data-product-specs]').value = JSON.stringify(item.specs || {}, null, 2);
    form.querySelector('[data-product-tags]').value = (item.tags || []).join(', ');
    form.querySelector('[data-product-analogs]').value = (item.analogs || []).join(', ');
    form.querySelector('[data-product-compatibility]').value = (item.compatibility || []).join(', ');
    form.querySelector('[data-product-images]').value = (item.images || []).map(image => typeof image === 'string' ? image : image.url || '').filter(Boolean).join('\n');
    form.querySelector('[data-product-status]').value = item.publicationStatus || 'published';
    form.querySelector('[data-product-demo]').checked = item.isDemo === true;
    form.querySelector('[data-product-active]').checked = item.isActive !== false;
    form.querySelector('[data-product-no-image]').checked = item.noImageApproved === true;
    for (const channel of ['website','kaspi','halyk','forte']) {
      const listing = (item.channelListings || []).find(value => value.channelId === channel) || {};
      form.querySelector(`[data-channel-price="${channel}"]`).value = listing.price ?? '';
      form.querySelector(`[data-channel-stock="${channel}"]`).value = listing.stockQty ?? '';
      form.querySelector(`[data-channel-url="${channel}"]`).value = listing.externalUrl || '';
      form.querySelector(`[data-channel-external="${channel}"]`).value = listing.externalProductId || '';
    }
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
};

const loadAdminCatalog = async () => {
  const [products, categories, history] = await Promise.all([
    adminRequest('/api/admin/shop/products?limit=300'),
    adminRequest('/api/admin/shop/categories'),
    adminRequest('/api/admin/shop/history?limit=50'),
  ]);
  const categorySelect = document.querySelector('[data-product-category]');
  const categoryList = document.querySelector('[data-admin-categories-list]');
  if (categorySelect) categorySelect.innerHTML = (categories.items || []).map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)}</option>`).join('');
  renderAdminProductList(products.items || []);
  if (categoryList) categoryList.innerHTML = (categories.items || []).map(item => `
    <div class="admin-history-item"><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.slug)}</small></span><div class="admin-actions"><button class="button button-secondary" type="button" data-category-edit="${escapeHtml(item.id)}">Изменить</button><button class="button button-ghost" type="button" data-category-archive="${escapeHtml(item.id)}">Скрыть</button></div></div>
  `).join('') || '<p>Категорий пока нет.</p>';
  categoryList?.querySelectorAll('[data-category-archive]').forEach(button => button.addEventListener('click', async () => {
    if (!window.confirm('Скрыть категорию?')) return;
    try { await adminRequest(`/api/admin/shop/categories/${encodeURIComponent(button.dataset.categoryArchive)}`, { method:'DELETE' }); await loadAdminCatalog(); }
    catch (error) { document.querySelector('[data-admin-status]').textContent = error.message; }
  }));
  categoryList?.querySelectorAll('[data-category-edit]').forEach(button => button.addEventListener('click', () => {
    const item = (categories.items || []).find(value => value.id === button.dataset.categoryEdit);
    if (!item) return;
    const form = document.querySelector('[data-admin-category-form]');
    form.querySelector('[data-category-id]').value = item.id;
    form.querySelector('[data-category-title]').value = item.title || '';
    form.querySelector('[data-category-slug]').value = item.slug || '';
    form.querySelector('[data-category-description]').value = item.description || '';
    form.querySelector('[data-category-image]').value = item.image || '';
    form.querySelector('[data-category-sort]').value = item.sortOrder ?? 0;
  }));
  const historyTarget = document.querySelector('[data-admin-change-history]');
  if (historyTarget) historyTarget.innerHTML = (history.items || []).map(item => `
    <div class="admin-history-item"><span><strong>${escapeHtml(item.entity_type)} · ${escapeHtml(item.action)}</strong><small>${escapeHtml(item.entity_id)} · ${new Date(item.created_at).toLocaleString('ru-RU')}</small></span></div>
  `).join('') || '<p>История пока пуста.</p>';
};

const bindAdminCms = () => {
  const productForm = document.querySelector('[data-admin-product-form]');
  const imageUpload = productForm?.querySelector('[data-product-image-upload]');
  imageUpload?.addEventListener('change', async event => {
    const files = [...(event.target.files || [])];
    const status = productForm.querySelector('[data-product-image-status]');
    const textarea = productForm.querySelector('[data-product-images]');
    if (!files.length) return;
    try {
      for (const file of files) {
        if (file.size > 3 * 1024 * 1024) throw new Error(`${file.name}: максимум 3 МБ.`);
        if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)) throw new Error(`${file.name}: неподдерживаемый формат.`);
        if (status) status.textContent = `Загружаю ${file.name}…`;
        const dataUrl = await new Promise((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
          reader.readAsDataURL(file);
        });
        const result = await adminRequest('/api/admin/shop/media',{method:'POST',body:JSON.stringify({filename:file.name,mimeType:file.type,dataBase64:dataUrl})});
        const current = textarea.value.split('\n').map(value=>value.trim()).filter(Boolean);
        current.push(result.asset.url);
        textarea.value = current.join('\n');
      }
      if (status) status.textContent = 'Изображения загружены и добавлены в карточку. Не забудьте сохранить товар.';
    } catch(error) { if(status) status.textContent = error.message; }
    finally { event.target.value = ''; }
  });
  productForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const value = selector => productForm.querySelector(selector)?.value ?? '';
    const channelListings = ['website','kaspi','halyk','forte'].map(channel => ({
      channelId: channel,
      price: value(`[data-channel-price="${channel}"]`),
      stockQty: value(`[data-channel-stock="${channel}"]`),
      externalUrl: value(`[data-channel-url="${channel}"]`),
      externalProductId: value(`[data-channel-external="${channel}"]`),
      currency: 'KZT',
      syncStatus: 'draft',
    }));
    const payload = {
      title:value('[data-product-title]').trim(), slug:value('[data-product-slug]').trim(), sku:value('[data-product-sku]').trim(),
      categoryId:value('[data-product-category]'), brand:value('[data-product-brand]').trim(), productType:value('[data-product-type]').trim(),
      description:value('[data-product-description]').trim(), size:value('[data-product-size]').trim(), material:value('[data-product-material]').trim(),
      compatibility:value('[data-product-compatibility]').split(',').map(item=>item.trim()).filter(Boolean),
      tags:value('[data-product-tags]').split(',').map(item=>item.trim()).filter(Boolean),
      analogs:value('[data-product-analogs]').split(',').map(item=>item.trim()).filter(Boolean),
      innerD:value('[data-product-inner-d]') === '' ? null : Number(value('[data-product-inner-d]')),
      outerD:value('[data-product-outer-d]') === '' ? null : Number(value('[data-product-outer-d]')),
      height:value('[data-product-height]') === '' ? null : Number(value('[data-product-height]')),
      unit:value('[data-product-unit]').trim() || 'шт',
      images:value('[data-product-images]').split('\n').map(item=>item.trim()).filter(Boolean),
      publicationStatus:value('[data-product-status]'), isActive:productForm.querySelector('[data-product-active]').checked,
      isDemo:productForm.querySelector('[data-product-demo]').checked,
      noImageApproved:productForm.querySelector('[data-product-no-image]').checked, channelListings,
    };
    try {
      payload.specs = JSON.parse(value('[data-product-specs]') || '{}');
      if (!payload.specs || typeof payload.specs !== 'object' || Array.isArray(payload.specs)) throw new Error('Характеристики должны быть JSON-объектом.');
      if (payload.images.some(image => !(/^https:\/\//i.test(image) || /^\/api\/shop\/media\/[a-f0-9-]+$/i.test(image)))) throw new Error('Изображения должны быть HTTPS-ссылками или загруженными медиа REZO MARKET.');
      const id = value('[data-product-id]');
      await adminRequest(id ? `/api/admin/shop/products/${encodeURIComponent(id)}` : '/api/admin/shop/products', {
        method:id ? 'PATCH' : 'POST', body:JSON.stringify(payload),
      });
      resetAdminProductForm();
      await loadAdminCatalog();
      document.querySelector('[data-admin-status]').textContent = 'Карточка товара сохранена.';
    } catch (error) { document.querySelector('[data-admin-status]').textContent = error.message; }
  });
  document.querySelector('[data-product-reset]')?.addEventListener('click', resetAdminProductForm);
  const categoryForm = document.querySelector('[data-admin-category-form]');
  categoryForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const value = selector => categoryForm.querySelector(selector)?.value.trim() || '';
    const id = value('[data-category-id]');
    const payload = { title:value('[data-category-title]'), slug:value('[data-category-slug]'), description:value('[data-category-description]'), image:value('[data-category-image]'), sortOrder:Number(value('[data-category-sort]')) || 0, isActive:true };
    try {
      await adminRequest(id ? `/api/admin/shop/categories/${encodeURIComponent(id)}` : '/api/admin/shop/categories', {
        method:id ? 'PATCH' : 'POST', body:JSON.stringify(payload),
      });
      categoryForm.reset(); categoryForm.querySelector('[data-category-id]').value = '';
      await loadAdminCatalog();
      document.querySelector('[data-admin-status]').textContent = 'Категория сохранена.';
    } catch (error) { document.querySelector('[data-admin-status]').textContent = error.message; }
  });
  document.querySelector('[data-category-reset]')?.addEventListener('click', () => categoryForm.reset());
};

const renderAdminModal = () => {
  const body = document.querySelector('[data-admin-modal-body]');
  if (!body) return;

  body.innerHTML = `
    <div class="admin-panel">
      <div class="admin-card admin-access-card">
        <h3>Доступ администратора</h3>
        <p>В локальном предпросмотре вход выполняется автоматически. Сервер разрешает этот режим только при отдельном включении Dev Mode в изолированной среде.</p>
        <div class="admin-dev-control">
          <span class="admin-dev-indicator" data-admin-dev-indicator>Проверка локального режима…</span>
        </div>
        <p data-admin-status role="status" aria-live="polite">Проверяем доступ к локальному backend…</p>
      </div>
      <div class="admin-card">
        <h3>Импорт каталога Kaspi</h3>
        <p>Загрузите CSV или JSON-экспорт. Сначала создаётся предпросмотр, товары не публикуются до отдельного подтверждения.</p>
        <label>Файл CSV / JSON<input type="file" accept=".csv,.json,application/json,text/csv" data-import-file /></label>
        <label>Или вставьте CSV / JSON<textarea rows="8" data-import-payload placeholder='[{"source_external_id":"123456789","source_url":"https://kaspi.kz/shop/p/item-123456789/","title":"Название","category":"Категория Kaspi","price":1000,"currency":"KZT","image_urls":["https://..."]}]'></textarea></label>
        <label>Ссылка на магазин Kaspi<input type="url" data-import-source placeholder="https://kaspi.kz/shop/..." /></label>
        <label>Сопоставление категорий JSON<textarea rows="3" data-import-mappings placeholder='{"Категория Kaspi":"slug-kategorii-na-sayte"}'></textarea></label>
        <div class="admin-actions"><button class="button button-primary" type="button" data-import-preview>Проверить и подготовить импорт</button></div>
        <div data-import-result></div>
      </div>
      <div class="admin-card">
        <h3>Сопоставление категорий</h3>
        <div class="admin-inline">
          <input type="text" placeholder="Название категории Kaspi" data-map-source />
          <select data-map-target>${state.categories.map(category => `<option value="${escapeHtml(category.slug)}">${escapeHtml(category.title)}</option>`).join('')}</select>
          <button class="button button-secondary" type="button" data-map-save>Сохранить</button>
        </div>
        <p>Сопоставление применяется при следующем предпросмотре импорта.</p>
      </div>
      <div class="admin-card">
        <h3>История импорта</h3>
        <div data-import-history>Подключите ключ администратора, чтобы загрузить историю.</div>
      </div>
      <div class="admin-card admin-cms-card">
        <h3>Управление каталогом</h3>
        <p>Создание и редактирование карточек, статусы публикации и предложения по каналам продаж. Изображения добавляются по HTTPS-ссылкам.</p>
        <form data-admin-product-form class="admin-cms-form">
          <input type="hidden" data-product-id />
          <div class="admin-inline">
            <label>Название<input required data-product-title /></label>
            <label>Slug<input required data-product-slug /></label>
            <label>Артикул / SKU<input data-product-sku /></label>
          </div>
          <div class="admin-inline">
            <label>Категория<select data-product-category></select></label>
            <label>Бренд<input data-product-brand /></label>
            <label>Тип товара<input data-product-type /></label>
          </div>
          <label>Описание<textarea rows="3" data-product-description></textarea></label>
          <div class="admin-inline">
            <label>Размер<input data-product-size /></label>
            <label>Материал<input data-product-material /></label>
            <label>Совместимость<input data-product-compatibility placeholder="Через запятую" /></label>
          </div>
          <div class="admin-inline">
            <label>Внутренний диаметр<input type="number" min="0" step="0.01" data-product-inner-d /></label>
            <label>Внешний диаметр<input type="number" min="0" step="0.01" data-product-outer-d /></label>
            <label>Высота<input type="number" min="0" step="0.01" data-product-height /></label>
            <label>Единица измерения<input data-product-unit value="шт" /></label>
          </div>
          <div class="admin-inline"><label>Теги<input data-product-tags placeholder="Через запятую" /></label><label>Аналоги (slug)<input data-product-analogs placeholder="Через запятую" /></label></div>
          <label>Характеристики (JSON)<textarea rows="3" data-product-specs placeholder='{"Мощность":"100 Вт"}'></textarea></label>
          <label>Загрузить изображения (JPEG, PNG, WebP, GIF · до 3 МБ на файл)<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple data-product-image-upload /></label>
          <label>Изображения (URL, по одному на строку)<textarea rows="3" data-product-images placeholder="/api/shop/media/… или https://…"></textarea></label>
          <div data-product-image-status aria-live="polite"></div>
          <div class="admin-inline">
            <label>Публикация<select data-product-status><option value="draft">Черновик</option><option value="published">Опубликован</option></select></label>
            <label class="admin-check"><input type="checkbox" data-product-active checked /> Активен</label>
            <label class="admin-check"><input type="checkbox" data-product-demo /> Демо-запись</label>
            <label class="admin-check"><input type="checkbox" data-product-no-image /> Разрешить без фото</label>
          </div>
          <h4>Цены, остатки и ссылки по каналам</h4>
          <div class="admin-channel-grid">
            <fieldset data-channel="website"><legend>Сайт</legend><label>Цена, ₸<input type="number" min="0" step="1" data-channel-price="website" /></label><label>Остаток<input type="number" min="0" step="1" data-channel-stock="website" /></label><label>Ссылка на товар<input type="url" data-channel-url="website" placeholder="https://" /></label><label>Внешний ID<input data-channel-external="website" /></label></fieldset><fieldset data-channel="kaspi"><legend>Kaspi</legend><label>Цена, ₸<input type="number" min="0" step="1" data-channel-price="kaspi" /></label><label>Остаток<input type="number" min="0" step="1" data-channel-stock="kaspi" /></label><label>Ссылка на товар<input type="url" data-channel-url="kaspi" placeholder="https://" /></label><label>Внешний ID<input data-channel-external="kaspi" /></label></fieldset><fieldset data-channel="halyk"><legend>Halyk Market</legend><label>Цена, ₸<input type="number" min="0" step="1" data-channel-price="halyk" /></label><label>Остаток<input type="number" min="0" step="1" data-channel-stock="halyk" /></label><label>Ссылка на товар<input type="url" data-channel-url="halyk" placeholder="https://" /></label><label>Внешний ID<input data-channel-external="halyk" /></label></fieldset><fieldset data-channel="forte"><legend>ForteMarket</legend><label>Цена, ₸<input type="number" min="0" step="1" data-channel-price="forte" /></label><label>Остаток<input type="number" min="0" step="1" data-channel-stock="forte" /></label><label>Ссылка на товар<input type="url" data-channel-url="forte" placeholder="https://" /></label><label>Внешний ID<input data-channel-external="forte" /></label></fieldset>
          </div>
          <div class="admin-actions"><button class="button button-primary" type="submit">Сохранить товар</button><button class="button button-secondary" type="button" data-product-reset>Новый товар</button></div>
        </form>
        <div data-admin-products-list>Подключите ключ администратора.</div>
      </div>
      <div class="admin-card">
        <h3>Категории</h3>
        <form data-admin-category-form class="admin-inline">
          <input type="hidden" data-category-id />
          <label>Название<input required data-category-title /></label>
          <label>Slug<input required data-category-slug /></label>
          <label>Описание<input data-category-description /></label>
          <label>URL изображения<input type="url" data-category-image placeholder="https://" /></label>
          <label>Порядок<input type="number" data-category-sort value="0" /></label>
          <button class="button button-secondary" type="submit">Сохранить категорию</button>
          <button class="button button-ghost" type="button" data-category-reset>Новая</button>
        </form>
        <div data-admin-categories-list></div>
      </div>
      <div class="admin-card">
        <h3>История изменений</h3>
        <div data-admin-change-history>Подключите ключ администратора.</div>
      </div>
      <div class="admin-card">
        <h3>Состояние каталога</h3>
        <p>Загруженные категории: <strong>${state.categories.length}</strong>.</p>
        <p>Импорт не удаляет товары, которых не оказалось в очередной выгрузке.</p>
      </div>
    </div>
  `;

  const status = body.querySelector('[data-admin-status]');
  const devIndicator = body.querySelector('[data-admin-dev-indicator]');
  const devEnabled = IS_LOCAL_ADMIN_PREVIEW;
  if (devEnabled) writeSessionStorage('rezo_market_dev_mode', 'enabled');
  else removeSessionStorage('rezo_market_dev_mode');
  devIndicator.textContent = devEnabled ? 'Автовход включён' : 'Только локальный вход';
  const mountAdminWorkspace = async () => {
    const session = await adminRequest('/api/admin/shop/session');
    const role = session.permissions?.role || 'editor';
    if (role === 'editor') {
      [...body.querySelectorAll('.admin-card')].slice(1).forEach(node => { node.hidden = true; });
    } else {
      await loadImportHistory();
      await loadAdminCatalog();
      bindAdminCms();
    }
    await adminP2.mountAdminP2(body, adminRequest);
    if (status) status.textContent = `Доступ подтверждён. Роль: ${role}.`;
  };
  if (IS_LOCAL_ADMIN_PREVIEW) {
    mountAdminWorkspace().catch(error => {
      removeSessionStorage('rezo_market_dev_mode');
      if (devIndicator) devIndicator.textContent = 'Недоступен';
      if (status) status.textContent = `Автовход не выполнен: ${error.message}. Проверьте локальный backend и REZO_DEV_MODE.`;
    });
  } else if (status) {
    status.textContent = 'Автоматический вход доступен только в локальном предпросмотре. Для удалённого окружения требуется отдельная защищённая авторизация.';
  }
  body.querySelector('[data-import-file]')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    body.querySelector('[data-import-payload]').value = await file.text();
  });
  body.querySelector('[data-import-preview]')?.addEventListener('click', async () => {
    try {
      const source = body.querySelector('[data-import-payload]').value.trim();
      const parsed = source.startsWith('[') || source.startsWith('{') ? JSON.parse(source) : parseImportCsv(source);
      const rows = Array.isArray(parsed) ? parsed : parsed.rows;
      const mappingsText = body.querySelector('[data-import-mappings]').value.trim();
      const categoryMappings = mappingsText ? JSON.parse(mappingsText) : {};
      const result = await adminRequest('/api/admin/shop/imports/preview', {
        method: 'POST',
        body: JSON.stringify({
          sourcePlatform: 'kaspi',
          sourceUrl: body.querySelector('[data-import-source]').value.trim() || null,
          rows,
          categoryMappings,
        }),
      });
      renderImportBatch(result.batch);
      if (status) status.textContent = 'Предпросмотр готов. Проверьте ошибки и сопоставление категорий.';
      await loadImportHistory();
    } catch (error) {
      if (status) status.textContent = error.message || 'Не удалось подготовить импорт.';
    }
  });
  body.querySelector('[data-map-save]')?.addEventListener('click', async () => {
    try {
      const result = await adminRequest('/api/admin/shop/imports/category-mappings', {
        method: 'PUT',
        body: JSON.stringify({
          sourcePlatform: 'kaspi',
          sourceCategory: body.querySelector('[data-map-source]').value.trim(),
          categorySlug: body.querySelector('[data-map-target]').value,
        }),
      });
      if (status) status.textContent = `Категория сопоставлена: ${result.mapping.source_category}.`;
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  });
};

const renderContentPage = async (match) => {
  const slug = decodeURIComponent(match[1] || '');
  setPageTitle('Загрузка страницы — REZO MARKET');
  setAppContent(createElement('<section class="page-panel"><p>Загрузка страницы…</p></section>'));
  try {
    const result = await api.fetchContentPage(slug);
    const page = result.page;
    setPageTitle(page.seo_title || page.title, page.seo_description || page.title);
    const content = escapeHtml(page.content || '').replace(/\n/g, '<br>');
    setAppContent(createElement(`<article class="page-panel cms-public-page"><nav class="catalog-breadcrumb"><a data-link href="/">Главная</a><span>/</span><span>${escapeHtml(page.title)}</span></nav><h1>${escapeHtml(page.title)}</h1><div class="cms-public-content">${content}</div></article>`));
  } catch (error) {
    setPageTitle('Страница не найдена — REZO MARKET');
    setAppContent(createElement(`<section class="page-panel"><h1>Страница не найдена</h1><p>${escapeHtml(error.message || 'Эта страница не опубликована или больше не существует.')}</p><a class="button button-primary" data-link href="/">На главную</a></section>`));
  }
};

const renderAdmin = () => {
  setPageTitle('Админ-панель');
  renderAdminModal();
};

const renderAdminFull = () => {
  setPageTitle('Админ-панель — полный режим');
  renderAdminModal();
};

routeDefinitions = [
  { pattern: /^\/$/, title: 'REZO MARKET — онлайн-магазин товаров', action: renderHome },
  { pattern: /^\/sitemap\/?$/, title: 'Карта сайта — REZO MARKET', action: renderSitemap },
  { pattern: /^\/catalog\/?$/, title: 'Каталог — REZO MARKET', action: renderCatalog },
  { pattern: /^\/catalog\/([^/]+)\/?$/, title: 'Категория каталога', action: renderCategory },
  { pattern: /^\/product\/([^/]+)\/?$/, title: 'Карточка товара', action: renderProduct },
  { pattern: /^\/search\/?$/, title: 'Поиск по каталогу', action: renderSearch },
  { pattern: /^\/selection\/?$/, title: 'Помощь с выбором', action: renderSelection },
  { pattern: /^\/assistant\/?$/, title: 'AI-помощник', action: renderAssistant },
  { pattern: /^\/cart\/?$/, title: 'Корзина', action: renderCart },
  { pattern: /^\/account\/?$/, title: 'Личный кабинет', action: renderAccount },
  { pattern: /^\/contacts\/?$/, title: 'О магазине', action: renderContacts },
  { pattern: /^\/how-to-order\/?$/, title: 'Как заказать', action: renderHowToOrder },
  { pattern: /^\/delivery\/?$/, title: 'Доставка', action: renderDelivery },
  { pattern: /^\/payment\/?$/, title: 'Оплата', action: renderPayment },
  { pattern: /^\/returns\/?$/, title: 'Возврат и обмен', action: renderReturns },
  { pattern: /^\/offer\/?$/, title: 'Условия покупки', action: renderOffer },
  { pattern: /^\/page\/([^/]+)\/?$/, title: 'Страница — REZO MARKET', action: renderContentPage },
  { pattern: /^\/admin\/full\/?$/, title: 'Админ-панель — полный режим', action: renderAdminFull },
  { pattern: /^\/admin\/?$/, title: 'Админ-панель', action: renderAdmin },
];

const navigate = (path, options = {}) => {
  const requestedRoute = path.startsWith('#/') ? path.slice(1) : path;
  const normalizedRoute = stripAppBasePath(requestedRoute);
  const route = APP_BASE_PATH
    ? `${APP_BASE_PATH}${normalizedRoute.startsWith('/') ? normalizedRoute : `/${normalizedRoute}`}`
    : normalizedRoute;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== route || window.location.hash.startsWith('#/')) {
    if (options.replace) window.history.replaceState({}, '', route);
    else window.history.pushState({}, '', route);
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
  if (match && notFoundFrame) {
    cancelAnimationFrame(notFoundFrame);
    notFoundFrame = 0;
    notFoundResizeObserver?.disconnect();
  }
  renderHeader();
  renderMobileNav();
  const isAdminRoute = path === '/admin' || path === '/admin/full';
  getAdminBackdrop()?.classList.toggle('full-admin', path === '/admin/full');
  setAdminModalOpen(isAdminRoute);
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
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
};

const refreshCart = async () => {
  try {
    const cart = await cartStore.initCart();
    state.currentCart = cart;
    state.cartError = null;
    return true;
  } catch (error) {
    state.cartError = error.message || 'Не удалось загрузить корзину';
    console.warn('[cart.refresh]', state.cartError);
    return false;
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
    const [categoriesResponse, productsResponse] = await Promise.all([
      api.fetchCategories(),
      api.fetchProducts({ page: 1, limit: 100 }),
    ]);
    state.hasRealCatalogProducts = (productsResponse.items || []).some(product => !isDemoProduct(product));
    const activeCategories = (categoriesResponse.items || []).filter(category => Number(category.productsCount || 0) > 0);
    state.categories = state.hasRealCatalogProducts
      ? activeCategories
      : IS_DEMO_MODE ? DEMO_CATEGORIES.map(category => ({ ...category, productsCount: DEMO_PRODUCTS.filter(product => product.category?.slug === category.slug).length })) : [];
  } catch (error) {
    state.categories = IS_DEMO_MODE ? DEMO_CATEGORIES.map(category => ({ ...category, productsCount: DEMO_PRODUCTS.filter(product => product.category?.slug === category.slug).length })) : [];
  }

  // The shell is rendered before catalog data arrives; refresh footer links now.
  renderFooter();
  await refreshCart();
  updateCartBadge();
  renderRoute();
};
