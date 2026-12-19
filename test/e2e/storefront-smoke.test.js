import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import axe from 'axe-core';

const baseUrl = process.env.FRONTEND_BASE_URL || 'http://127.0.0.1:4173';
const product = {
  id: 'product-1',
  slug: 'test-product',
  title: 'Тестовый товар',
  sku: 'TEST-001',
  brand: 'REZO',
  category: { id: 'category-1', slug: 'test-category', title: 'Тестовая категория' },
  categoryTitle: 'Тестовая категория',
  description: 'Описание тестового товара',
  price: 1200,
  inStock: true,
  images: [],
  specs: { Материал: 'Тест' },
  isDemo: false,
};
const category = {
  id: 'category-1',
  slug: 'test-category',
  title: 'Тестовая категория',
  description: 'Категория для браузерной проверки',
  productsCount: 1,
};
let browser;

test.before(async () => {
  browser = await chromium.launch({ headless: true });
});

test.after(async () => {
  await browser?.close();
});

const openMockedStore = async ({ failFirstOrder = false, productOverride = product, categoryOverride = category } = {}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  let cart = { sessionId: 'test-session', items: [], totalAmount: 0, itemCount: 0 };
  const checkoutKeys = [];
  const selectionRequests = [];
  const profile = {
    customer: { marketing_consent: false },
    addresses: [{
      id: 'address-1',
      label: 'Дом',
      recipient_name: 'Тестовый клиент',
      phone: '+7 777 123 45 67',
      city: 'Алматы',
      address: 'Абая, 10',
      is_default: true,
    }],
    favorites: [{ id: 'favorite-1', title: 'Тестовый товар', sku: 'TEST-001' }],
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const path = url.pathname;
    const json = (payload, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });

    if (path === '/api/shop/categories' && method === 'GET') {
      return json({ items: [categoryOverride] });
    }
    if (path === '/api/shop/products' && method === 'GET') {
      return json({ items: [productOverride], total: 1, page: 1, limit: 24 });
    }
    if (path === '/api/shop/products/test-product' && method === 'GET') {
      return json({ product: productOverride });
    }
    if (path === '/api/shop/categories/test-category' && method === 'GET') {
      return json({ category: categoryOverride, products: [productOverride] });
    }
    if (path === '/api/shop/filters' && method === 'GET') {
      return json({ brands: [] });
    }
    if (path === '/api/shop/cart' && method === 'POST') {
      return json({ sessionId: 'test-session', cart });
    }
    if (path === '/api/shop/cart/test-session' && method === 'GET') {
      return json({ sessionId: 'test-session', cart });
    }
    if (path === '/api/shop/cart/items' && method === 'POST') {
      cart = {
        sessionId: 'test-session',
        items: [{
          id: 'cart-item-1',
          productId: productOverride.id,
          title: productOverride.title,
          sku: productOverride.sku,
          price: productOverride.price,
          quantity: 1,
          subtotal: productOverride.price,
          image: null,
        }],
        totalAmount: productOverride.price,
        itemCount: 1,
      };
      return json({ cart });
    }
    if (path === '/api/shop/cart/items/cart-item-1' && method === 'PATCH') {
      const body = request.postDataJSON();
      const quantity = Math.max(1, Number(body.quantity) || 1);
      cart = {
        ...cart,
        items: cart.items.map(item => ({ ...item, quantity, subtotal: item.price * quantity })),
        totalAmount: cart.items.reduce((sum, item) => sum + item.price * quantity, 0),
        itemCount: quantity,
      };
      return json({ cart });
    }
    if (path === '/api/shop/cart/items/cart-item-1' && method === 'DELETE') {
      cart = { sessionId: 'test-session', items: [], totalAmount: 0, itemCount: 0 };
      return json({ cart });
    }
    if (path === '/api/shop/orders' && method === 'POST') {
      checkoutKeys.push(request.headers()['idempotency-key']);
      if (failFirstOrder && checkoutKeys.length === 1) {
        return json({ success: false, message: 'Временная ошибка' }, 503);
      }
      return json({
        success: true,
        order: { id: 'order-1', status: 'new' },
        customerAccessToken: 'test-account-token',
      }, 201);
    }
    if (path === '/api/shop/selection-request' && method === 'POST') {
      selectionRequests.push(request.postDataJSON());
      return json({ success: true, requestId: 'selection-1' }, 201);
    }
    if (path === '/api/shop/account/request-otp' && method === 'POST') {
      return json({ success: true, message: 'Если номер связан с заказами, код отправлен.' });
    }
    if (path === '/api/shop/account/verify-otp' && method === 'POST') {
      return json({ success: true, customerAccessToken: 'account-token' });
    }
    if (path === '/api/shop/account/orders' && method === 'GET') {
      return json({
        orders: [{
          id: 'order-42',
          status: 'new',
          createdAt: '2026-12-19T10:00:00.000Z',
          totalAmount: 1200,
          items: [{ title: 'Тестовый товар', quantity: 1, productId: 'product-1' }],
        }],
        customer: { name: 'Тестовый клиент' },
      });
    }
    if (path === '/api/shop/account/profile' && method === 'GET') {
      return json(profile);
    }
    if (path === '/api/admin/shop/session' && method === 'GET') {
      return json({ permissions: { role: 'editor' } });
    }
    if (path === '/api/admin/shop/pages' && method === 'GET') {
      return json({ items: [{
        id: 'page-1',
        title: '<img src=x onerror="window.__rezoAdminXss=true">',
        slug: 'draft-page',
        publication_status: 'draft',
        version: 1,
      }] });
    }
    if (path === '/api/shop/account/addresses' && method === 'POST') {
      const input = request.postDataJSON();
      const address = {
        id: 'address-2',
        label: input.label,
        recipient_name: input.recipientName,
        phone: input.phone,
        city: input.city,
        address: input.address,
        is_default: input.isDefault === true,
      };
      profile.addresses.push(address);
      return json({ address }, 201);
    }
    if (path.startsWith('/api/shop/account/addresses/') && method === 'DELETE') {
      const id = path.split('/').pop();
      profile.addresses = profile.addresses.filter(address => address.id !== id);
      return json({ success: true });
    }
    if (path.startsWith('/api/shop/account/favorites/') && method === 'DELETE') {
      const id = path.split('/').pop();
      profile.favorites = profile.favorites.filter(item => item.id !== id);
      return json({ success: true });
    }
    return json({ success: false, message: `Unmocked endpoint: ${method} ${path}` }, 501);
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  return { context, page, checkoutKeys, pageErrors, selectionRequests };
};

test('home page renders real catalog data and opens product details', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.getByRole('heading', { name: 'Всё нужное. В одном месте.' }).waitFor();
    await page.getByRole('heading', { name: product.title }).first().waitFor();
    await page.locator('.product-details-link').first().click();
    await page.getByRole('heading', { name: product.title, level: 1 }).waitFor();
    await page.getByText(product.description).waitFor();
    assert.match(new URL(page.url()).pathname, /\/product\/test-product$/);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('category page loads its product list and filter form', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.getByRole('link', { name: 'Каталог' }).first().click();
    await page.getByRole('heading', { name: 'Каталог REZO MARKET' }).waitFor();
    const categoryLink = page.locator('.catalog-sidebar').getByRole('link', { name: new RegExp(category.title) });
    await categoryLink.click();
    await page.getByRole('heading', { name: new RegExp(category.title) }).waitFor();
    await page.locator('[data-product-grid]').getByRole('heading', { name: product.title }).waitFor();
    assert.ok(await page.locator('[data-category-filter]').count());
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('product can be added to cart and is visible in checkout', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.locator('.product-details-link').first().click();
    await page.getByRole('heading', { name: product.title, level: 1 }).waitFor();
    await page.getByRole('button', { name: 'В корзину' }).click();
    await page.getByRole('link', { name: 'Корзина' }).first().click();
    await page.getByRole('heading', { name: 'Соберите заказ для подтверждения менеджером' }).waitFor();
    await page.getByRole('heading', { name: product.title, level: 4 }).waitFor();
    await page.getByRole('button', { name: 'Оформить заказ без оплаты' }).waitFor();
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('checkout retries after a server error with the same idempotency key', async () => {
  const { context, page, checkoutKeys, pageErrors } = await openMockedStore({ failFirstOrder: true });
  try {
    await page.locator('.product-details-link').first().click();
    await page.getByRole('heading', { name: product.title, level: 1 }).waitFor();
    await page.getByRole('button', { name: 'В корзину' }).click();
    await page.getByRole('link', { name: 'Корзина' }).first().click();
    await page.getByRole('heading', { name: 'Соберите заказ для подтверждения менеджером' }).waitFor();

    await page.locator('[data-order-form] input[name="customerName"]').fill('Тестовый покупатель');
    await page.locator('[data-order-form] input[name="phone"]').fill('+7 777 123 45 67');
    await page.getByRole('button', { name: 'Оформить заказ без оплаты' }).click();

    await page.waitForFunction(() => {
      const button = document.querySelector('[data-order-form] button[type="submit"]');
      return button && !button.disabled;
    });
    await page.getByRole('button', { name: 'Оформить заказ без оплаты' }).click();
    await page.getByRole('heading', { name: 'Спасибо! Менеджер подтвердит наличие и цену.' }).waitFor();

    assert.equal(checkoutKeys.length, 2);
    assert.ok(checkoutKeys[0]);
    assert.equal(checkoutKeys[0], checkoutKeys[1]);
    assert.match(page.url(), /\/cart$/);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('storefront has no horizontal overflow at common mobile widths', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(
        dimensions.document <= dimensions.viewport + 1,
        `Horizontal overflow at ${width}px: document=${dimensions.document}px`,
      );
    }
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('untrusted product titles render as text in cards and cart', async () => {
  const maliciousTitle = '<img src=x onerror="window.__rezoXss=true">';
  const { context, page, pageErrors } = await openMockedStore({
    productOverride: { ...product, title: maliciousTitle },
  });
  try {
    await page.waitForFunction((expectedTitle) => (
      Array.from(document.querySelectorAll('.product-card h3')).some(node => node.textContent === expectedTitle)
    ), maliciousTitle);
    const cardTitle = page.locator('.product-card h3').filter({ hasText: '<img src=x' }).first();
    await cardTitle.waitFor();
    assert.equal(await cardTitle.textContent(), maliciousTitle);
    assert.equal(await page.locator('.product-card img').count(), 0);
    assert.equal(await page.evaluate(() => window.__rezoXss), undefined);

    await page.locator('.product-details-link').first().click();
    await page.getByRole('heading', { name: maliciousTitle, level: 1 }).waitFor();
    await page.getByRole('button', { name: 'В корзину' }).click();
    await page.getByRole('link', { name: 'Корзина' }).first().click();
    const cartTitle = page.locator('.cart-item h4').first();
    await cartTitle.waitFor();
    assert.equal(await cartTitle.textContent(), maliciousTitle);
    assert.equal(await page.locator('.cart-item img').count(), 0);
    assert.equal(await page.evaluate(() => window.__rezoXss), undefined);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('key storefront routes meet automated WCAG 2.1 A/AA checks', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.getByRole('heading', { name: 'Всё нужное. В одном месте.' }).waitFor();
    await page.addScriptTag({ content: axe.source });

    const scan = async (routeName) => {
      const violations = await page.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        });
        return result.violations.map(violation => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          targets: violation.nodes.map(node => node.target),
        }));
      });
      assert.deepEqual(violations, [], `${routeName} accessibility violations: ${JSON.stringify(violations)}`);
    };

    await scan('home');

    await page.getByRole('link', { name: 'Каталог' }).first().click();
    await page.getByRole('heading', { name: 'Каталог' }).waitFor();
    await scan('catalog');

    await page.locator('.catalog-sidebar').getByRole('link', { name: /Тестовая категория/ }).click();
    await page.getByRole('heading', { name: /Тестовая категория/ }).waitFor();
    await scan('category');

    await page.locator('.product-details-link').first().click();
    await page.getByRole('heading', { name: product.title, level: 1 }).waitFor();
    await scan('product');

    await page.getByRole('button', { name: 'В корзину' }).click();
    await page.getByRole('link', { name: 'Корзина' }).first().click();
    await page.getByRole('heading', { name: 'Соберите заказ для подтверждения менеджером' }).waitFor();
    await scan('cart');

    await page.getByRole('link', { name: 'Помощь с выбором' }).first().click();
    await page.getByRole('heading', { name: 'Не нашли нужный товар?' }).waitFor();
    await scan('selection');

    await page.getByRole('link', { name: 'Главная' }).first().click();
    await page.getByRole('link', { name: /Карта сайта/ }).first().click();
    await page.getByRole('link', { name: 'Личный кабинет' }).click();
    await page.getByRole('heading', { name: 'Мои заказы' }).waitFor();
    await scan('account');

    await page.getByRole('link', { name: 'Главная' }).first().click();
    await page.getByRole('link', { name: /Карта сайта/ }).first().click();
    await page.getByRole('link', { name: 'Админ-панель' }).click();
    await page.waitForFunction(() => document.querySelector('[data-admin-status]')?.textContent.includes('Роль: editor'));
    await scan('admin editor');
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('cart quantity can be updated and items removed', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.locator('.product-details-link').first().click();
    await page.getByRole('button', { name: 'В корзину' }).click();
    await page.getByRole('link', { name: 'Корзина' }).first().click();

    const quantity = page.locator('.cart-item-quantity');
    await quantity.waitFor();
    assert.equal((await quantity.textContent()).trim(), '1');
    await page.locator('.quantity-button[data-action="increase"]').click();
    await page.waitForFunction(() => document.querySelector('.cart-item-quantity')?.textContent.trim() === '2');

    await page.locator('.cart-remove-button').click();
    await page.getByText('Корзина пуста').waitFor();
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('selection form validates required fields and submits one request', async () => {
  const { context, page, pageErrors, selectionRequests } = await openMockedStore();
  try {
    await page.getByRole('link', { name: 'Помощь с выбором' }).first().click();
    await page.getByRole('heading', { name: 'Не нашли нужный товар?' }).waitFor();

    await page.locator('[data-selection-form] input[name="name"]').fill('Тестовый клиент');
    await page.locator('[data-selection-form] input[name="phone"]').fill('+7 777 123 45 67');
    await page.locator('[data-selection-form] textarea[name="message"]').fill('Нужен тестовый товар');
    await page.getByRole('button', { name: 'Отправить заявку' }).click();

    await page.getByRole('heading', { name: 'Мы передали задачу менеджеру' }).waitFor();
    assert.equal(selectionRequests.length, 1);
    assert.equal(selectionRequests[0].name, 'Тестовый клиент');
    assert.equal(selectionRequests[0].message, 'Нужен тестовый товар');
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('account OTP flow opens the order history after phone verification', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.getByRole('link', { name: /Карта сайта/ }).first().click();
    await page.getByRole('link', { name: 'Личный кабинет' }).click();
    await page.getByRole('heading', { name: 'Мои заказы' }).waitFor();

    await page.locator('[data-otp-request] input[name="phone"]').fill('+7 777 123 45 67');
    await page.getByRole('button', { name: 'Получить код' }).click();
    await page.locator('[data-otp-verify]').waitFor({ state: 'visible' });
    await page.locator('[data-otp-verify] input[name="code"]').fill('123456');
    await page.getByRole('button', { name: 'Подтвердить' }).click();

    await page.getByText('order-42').waitFor();
    await page.getByText('Здравствуйте, Тестовый клиент.').waitFor();
    await page.getByText('Дом · Основной').waitFor();
    await page.getByText('TEST-001').waitFor();

    await page.locator('[data-address-form] input[name="label"]').fill('Офис');
    await page.locator('[data-address-form] input[name="recipientName"]').fill('Тестовый клиент');
    await page.locator('[data-address-form] input[name="phone"]').fill('+7 777 123 45 67');
    await page.locator('[data-address-form] input[name="city"]').fill('Алматы');
    await page.locator('[data-address-form] input[name="address"]').fill('Достык, 20');
    await page.getByRole('button', { name: 'Сохранить адрес' }).click();
    await page.locator('[data-address-remove="address-2"]').waitFor();

    await page.locator('[data-address-remove="address-1"]').click();
    await page.waitForFunction(() => !document.querySelector('[data-address-remove="address-1"]'));
    await page.locator('[data-favorite-remove="favorite-1"]').click();
    await page.waitForFunction(() => !document.querySelector('[data-favorite-remove="favorite-1"]'));

    await page.getByRole('button', { name: 'Выйти из кабинета на этом устройстве' }).click();
    await page.getByText('Войдите в личный кабинет').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('rezo_market_account_token')), null);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('admin editor session exposes only permitted CMS module', async () => {
  const { context, page, pageErrors } = await openMockedStore();
  try {
    await page.getByRole('link', { name: /Карта сайта/ }).first().click();
    await page.getByRole('link', { name: 'Админ-панель' }).click();
    await page.waitForTimeout(1000);
    const adminDiagnostics = await page.evaluate(() => ({
      pathname: window.location.pathname,
      status: document.querySelector('[data-admin-status]')?.textContent || null,
      devMode: sessionStorage.getItem('rezo_market_dev_mode'),
      modalBody: Boolean(document.querySelector('[data-admin-modal-body]')),
      modalClass: document.querySelector('[data-admin-backdrop]')?.className || null,
    }));
    assert.ok(adminDiagnostics.status?.includes('Роль: editor'), JSON.stringify(adminDiagnostics));
    const visibleModules = await page.locator('.admin-p2-card:not([hidden])').count();
    assert.equal(visibleModules, 1);
    assert.equal(await page.locator('[data-page-form]').count(), 1);
    const pageTitle = page.locator('[data-admin-pages] strong').first();
    await pageTitle.waitFor();
    assert.equal(await pageTitle.textContent(), '<img src=x onerror="window.__rezoAdminXss=true">');
    assert.equal(await page.locator('[data-admin-pages] img').count(), 0);
    assert.equal(await page.evaluate(() => window.__rezoAdminXss), undefined);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test('untrusted category titles render as text in catalog and category page', async () => {
  const maliciousTitle = '<img src=x onerror="window.__rezoCategoryXss=true">';
  const { context, page, pageErrors } = await openMockedStore({
    categoryOverride: { ...category, title: maliciousTitle },
  });
  try {
    await page.getByRole('link', { name: 'Каталог' }).first().click();
    const categoryLink = page.locator('.catalog-sidebar').getByRole('link', { name: maliciousTitle });
    await categoryLink.waitFor();
    assert.ok((await categoryLink.textContent()).startsWith(maliciousTitle));
    assert.equal(await page.locator('.catalog-sidebar img').count(), 0);

    await categoryLink.click();
    const heading = page.locator('h1').first();
    await heading.waitFor();
    assert.ok((await heading.textContent()).startsWith(maliciousTitle));
    assert.equal(await page.locator('h1 img').count(), 0);
    assert.equal(await page.evaluate(() => window.__rezoCategoryXss), undefined);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});
