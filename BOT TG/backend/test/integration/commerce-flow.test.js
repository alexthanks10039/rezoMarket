import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';

const backendUrl = (process.env.INTEGRATION_BACKEND_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const adminKey = process.env.INTEGRATION_ADMIN_KEY || process.env.ADMIN_KEY || '';

const assertSafeIntegrationTarget = () => {
  const required = {
    INTEGRATION_ENVIRONMENT: process.env.INTEGRATION_ENVIRONMENT === 'isolated',
    INTEGRATION_DATABASE_ISOLATED: process.env.INTEGRATION_DATABASE_ISOLATED === 'true',
    INTEGRATION_ALLOW_SIDE_EFFECTS: process.env.INTEGRATION_ALLOW_SIDE_EFFECTS === 'true',
    INTEGRATION_VENDURE_ISOLATED: process.env.INTEGRATION_VENDURE_ISOLATED === 'true',
    INTEGRATION_OPENSEARCH_ISOLATED: process.env.INTEGRATION_OPENSEARCH_ISOLATED === 'true',
    TELEGRAM_DRY_RUN: process.env.TELEGRAM_DRY_RUN === 'true',
    SMS_DRY_RUN: process.env.SMS_DRY_RUN === 'true',
    OTP_SECRET: Boolean(process.env.OTP_SECRET && process.env.OTP_SECRET.length >= 32),
    CRON_SECRET: Boolean(process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 32),
    INTEGRATION_ADMIN_KEY: Boolean(adminKey),
  };
  const missing = Object.entries(required).filter(([, ok]) => !ok).map(([key]) => key);
  if (missing.length) {
    throw new Error(`Integration test blocked. Use a disposable isolated stack and explicitly set: ${missing.join(', ')}. This suite creates real orders and triggers catalog sync. Vendure and OpenSearch must be disposable isolated services; Telegram must run in dry-run mode.`);
  }
};

const request = async (path, requestOptions = {}) => {
  assertSafeIntegrationTarget();
  const { timeoutMs = 30_000, allowError = false, ...options } = requestOptions;
  const response = await fetch(`${backendUrl}${path}`, {
    ...options,
    signal: options.signal || AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      'x-admin-dev-mode': 'true',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!allowError) assert.ok(response.ok, `${options.method || 'GET'} ${path} failed: ${response.status} ${text}`);
  return { response, body };
};

test('current commerce flow remains connected to Vendure and OpenSearch', async (t) => {
  let selectedProduct;
  let quote;
  let createdOrder;
  let idempotencyKey;
  let customerAccessToken;
  let secondOrder;
  let secondCustomerAccessToken;

  await t.test('isolated Vendure catalog is seeded from the backend fixture', async () => {
    const { response, body } = await request('/api/admin/integrations/vendure/import-seed', {
      method: 'POST',
      timeoutMs: 120_000,
      headers: { 'x-admin-key': adminKey },
    });

    assert.equal(response.status, 202);
    assert.equal(body.success, true);
    assert.equal(body.source, 'vendure');
    assert.ok(body.categories > 0, 'Expected seed categories');
    assert.ok(body.products > 0, 'Expected seed products');
    assert.ok(body.indexed > 0, 'Expected products indexed into isolated OpenSearch');
    assert.ok(body.persisted > 0, 'Expected Vendure products persisted to the local relational mapping');
  });

  await t.test('catalog returns persisted Neon products', async () => {
    const { body } = await request('/api/shop/products?limit=5');
    assert.equal(body.provider, 'neon');
    assert.ok(Array.isArray(body.items));
    assert.ok(body.items.length > 0);

    selectedProduct = body.items.find((item) => item.inStock && item.slug && item.sku);
    assert.ok(selectedProduct, 'Expected at least one in-stock product with slug and SKU');
    assert.equal(selectedProduct.currency, 'KZT');
  });

  await t.test('search finds the selected persisted catalog product', async () => {
    const query = encodeURIComponent(selectedProduct.sku);
    const { body } = await request(`/api/shop/search?q=${query}&limit=10`);
    assert.equal(body.success, true);
    assert.equal(body.provider, 'neon');
    assert.ok(body.items.some((item) => item.sku === selectedProduct.sku));
  });

  await t.test('checkout quote uses the persisted catalog price', async () => {
    const { body } = await request('/api/shop/checkout/quote', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
    });

    assert.equal(body.success, true);
    assert.equal(body.quote.ok, true);
    assert.equal(body.quote.source, 'neon');
    assert.equal(body.quote.currencyCode, 'KZT');
    assert.equal(body.quote.totalQuantity, 1);
    assert.ok(body.quote.totalWithTax > 0);
    assert.equal(body.quote.lines[0].sku, selectedProduct.sku);
    assert.equal(body.quote.lines[0].unitPrice, selectedProduct.price, 'Search and checkout must expose the same KZT major-unit price');
    quote = body.quote;
  });

  await t.test('order creation stores Vendure id, code and state', async () => {
    const marker = Date.now();
    idempotencyKey = `integration-checkout:${marker}`;
    customerAccessToken = randomBytes(32).toString('hex');
    const { body } = await request('/api/shop/orders', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: JSON.stringify({
        sessionId: `integration_${marker}`,
        customerAccessToken,
        customerName: 'Commerce Integration Test',
        phone: `7700${String(marker).slice(-7)}`,
        city: 'Almaty',
        contactMethod: 'phone',
        deliveryMethod: 'pickup',
        comment: `Automated integration test ${marker}`,
        marketingConsent: true,
        source: 'integration-test',
        sourcePage: '/integration-test',
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
    });

    assert.equal(body.success, true);
    assert.ok(body.order.id.startsWith('order_'));
    assert.equal(body.order.totalAmount, quote.totalWithTax);
    assert.ok(body.order.vendureOrderId);
    assert.ok(body.order.vendureOrderCode);
    assert.equal(body.order.vendureOrderState, 'Draft');
    assert.equal(body.order.vendureCurrencyCode, 'KZT');
    assert.equal(body.vendure.ok, true);
    createdOrder = body.order;
  });

  await t.test('idempotency key alone cannot disclose an existing order', async () => {
    const unauthorizedRetry = await request('/api/shop/orders', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: JSON.stringify({
        customerAccessToken: randomBytes(32).toString('hex'),
        customerName: 'Unauthorized Retry',
        phone: '77001112233',
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
      allowError: true,
    });
    assert.equal(unauthorizedRetry.response.status, 409);
    assert.equal(unauthorizedRetry.body.order, undefined);
    assert.equal(unauthorizedRetry.body.customerAccessToken, undefined);

    const authorizedRetry = await request('/api/shop/orders', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: JSON.stringify({
        customerAccessToken,
        customerName: 'Commerce Integration Test',
        phone: createdOrder.phone,
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
    });
    assert.equal(authorizedRetry.response.status, 200);
    assert.equal(authorizedRetry.body.duplicate, true);
    assert.equal(authorizedRetry.body.order.id, createdOrder.id);
    assert.equal(authorizedRetry.body.order.vendureOrderId, createdOrder.vendureOrderId);
    assert.equal(authorizedRetry.body.order.vendureCurrencyCode, 'KZT');
    assert.equal(authorizedRetry.body.customerAccessToken, customerAccessToken);
  });

  await t.test('second checkout with the same phone creates a separate order', async () => {
    secondCustomerAccessToken = randomBytes(32).toString('hex');
    const { body } = await request('/api/shop/orders', {
      method: 'POST',
      headers: { 'idempotency-key': `integration-second:${randomBytes(12).toString('hex')}` },
      body: JSON.stringify({
        customerAccessToken: secondCustomerAccessToken,
        customerName: 'Commerce Integration Test',
        phone: createdOrder.phone,
        city: 'Almaty',
        contactMethod: 'phone',
        deliveryMethod: 'pickup',
        source: 'integration-test',
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
    });

    assert.equal(body.success, true);
    assert.notEqual(body.order.id, createdOrder.id);
    secondOrder = body.order;
  });

  await t.test('customer cabinet token exposes only its own order', async () => {
    const { body } = await request('/api/shop/account/orders', {
      headers: { Authorization: `Bearer ${customerAccessToken}` },
    });

    assert.equal(body.success, true);
    assert.equal(body.orders.length, 1);
    assert.equal(body.orders[0].id, createdOrder.id);
    const secondAccount = await request('/api/shop/account/orders', {
      headers: { Authorization: `Bearer ${secondCustomerAccessToken}` },
    });
    assert.equal(secondAccount.body.orders.length, 1);
    assert.equal(secondAccount.body.orders[0].id, secondOrder.id);
    assert.equal(body.customer.phone, createdOrder.phone);
    const unverifiedProfile = await request('/api/shop/account/profile', {
      headers:{Authorization:`Bearer ${secondCustomerAccessToken}`},
      allowError:true,
    });
    assert.equal(unverifiedProfile.response.status,401);

    assertSafeIntegrationTarget();
    const invalidResponse = await fetch(`${backendUrl}/api/shop/account/orders`, {
      headers: { Authorization: `Bearer ${randomBytes(32).toString('hex')}` },
      signal: AbortSignal.timeout(30_000),
    });
    assert.equal(invalidResponse.status, 401);
  });

  await t.test('phone OTP grants verified customer-wide order history once', async () => {
    const unknownPhone = await request('/api/shop/account/request-otp', {
      method:'POST',
      body:JSON.stringify({phone:'79990000000'}),
    });
    assert.equal(unknownPhone.response.status,202);
    assert.equal(unknownPhone.body.message,'Если номер связан с заказами, код будет отправлен.');
    assert.equal(unknownPhone.body.debugCode,undefined);

    const requestOtp = await request('/api/shop/account/request-otp', {
      method:'POST',
      body:JSON.stringify({phone:createdOrder.phone}),
    });
    assert.equal(requestOtp.response.status,202);
    assert.match(requestOtp.body.debugCode,/^\d{6}$/,'OTP is visible only in the isolated SMS dry-run');

    const wrong = await request('/api/shop/account/verify-otp', {
      method:'POST',
      body:JSON.stringify({phone:createdOrder.phone,code:requestOtp.body.debugCode === '000000' ? '000001' : '000000'}),
      allowError:true,
    });
    assert.equal(wrong.response.status,401);

    const verified = await request('/api/shop/account/verify-otp', {
      method:'POST',
      body:JSON.stringify({phone:createdOrder.phone,code:requestOtp.body.debugCode}),
    });
    assert.equal(verified.body.success,true);
    assert.equal(typeof verified.body.customerAccessToken,'string');
    assert.ok(verified.body.customerAccessToken.length>=32);

    const history = await request('/api/shop/account/orders', {
      headers:{Authorization:`Bearer ${verified.body.customerAccessToken}`},
    });
    assert.equal(history.body.success,true);
    assert.equal(history.body.orders.length,2);
    assert.deepEqual(new Set(history.body.orders.map((order)=>order.id)),new Set([createdOrder.id,secondOrder.id]));

    const authHeaders={Authorization:`Bearer ${verified.body.customerAccessToken}`};
    const profile=await request('/api/shop/account/profile',{headers:authHeaders});
    assert.equal(profile.body.success,true);
    assert.equal(profile.body.customer.marketing_consent,true);
    assert.ok(Array.isArray(profile.body.addresses));
    assert.ok(Array.isArray(profile.body.favorites));

    const savedAddress=await request('/api/shop/account/addresses',{
      method:'POST',
      headers:authHeaders,
      body:JSON.stringify({label:'Дом',recipientName:'Integration Test',phone:createdOrder.phone,city:'Алматы',address:'Тестовый адрес 1',isDefault:true}),
    });
    assert.equal(savedAddress.response.status,201);
    const profileAfterAddress=await request('/api/shop/account/profile',{headers:authHeaders});
    assert.ok(profileAfterAddress.body.addresses.some((address)=>address.id===savedAddress.body.address.id&&address.is_default));

    const favorite=await request('/api/shop/account/favorites',{
      method:'POST',
      headers:authHeaders,
      body:JSON.stringify({productId:selectedProduct.id}),
    });
    assert.equal(favorite.response.status,201);
    const profileAfterFavorite=await request('/api/shop/account/profile',{headers:authHeaders});
    assert.ok(profileAfterFavorite.body.favorites.some((item)=>item.product_id===selectedProduct.id));
    const removedFavorite=await request(`/api/shop/account/favorites/${encodeURIComponent(favorite.body.favorite.id)}`,{method:'DELETE',headers:authHeaders});
    assert.equal(removedFavorite.body.success,true);
    const removedAddress=await request(`/api/shop/account/addresses/${encodeURIComponent(savedAddress.body.address.id)}`,{method:'DELETE',headers:authHeaders});
    assert.equal(removedAddress.body.success,true);

    const segments=await request('/api/admin/shop/automation/segments?segment=repeat',{headers:{'x-admin-key':adminKey}});
    assert.ok(segments.body.items.some(customer=>customer.id===profile.customer.id&&customer.segment==='repeat'));

    const noTokenRecovery=await request('/api/shop/cart/recovery-contact',{
      method:'POST',
      body:JSON.stringify({sessionId:'not-authorized',consent:true}),
      allowError:true,
    });
    assert.equal(noTokenRecovery.response.status,401);

    const missingRecovery=await request('/api/shop/cart/recovery-contact',{
      method:'POST',
      headers:authHeaders,
      body:JSON.stringify({sessionId:`missing_${randomBytes(8).toString('hex')}`,consent:true}),
      allowError:true,
    });
    assert.equal(missingRecovery.response.status,404,'A missing cart must not be accepted for recovery');

    const recoverySessionId=`integration_recovery_${randomBytes(8).toString('hex')}`;
    await request('/api/shop/cart',{method:'POST',body:JSON.stringify({sessionId:recoverySessionId})});
    await request('/api/shop/cart/items',{method:'POST',body:JSON.stringify({sessionId:recoverySessionId,productId:selectedProduct.slug,quantity:1})});
    const savedRecovery=await request('/api/shop/cart/recovery-contact',{
      method:'POST',
      headers:authHeaders,
      body:JSON.stringify({sessionId:recoverySessionId,consent:true}),
    });
    assert.equal(savedRecovery.body.success,true);
    const automation=await request('/api/internal/cron/shop-automation',{
      headers:{Authorization:`Bearer ${process.env.CRON_SECRET}`},
    });
    assert.equal(automation.body.success,true);
    assert.ok(automation.body.abandonedCartTasks>=1);
    const managerTasks=await request('/api/admin/shop/automation/tasks?status=all',{headers:{'x-admin-key':adminKey}});
    assert.ok(managerTasks.body.items.some(task=>task.task_type==='abandoned_cart'&&task.cart_session_id===recoverySessionId));
    const createdTask=managerTasks.body.items.find(task=>task.task_type==='abandoned_cart'&&task.cart_session_id===recoverySessionId);
    const completedTask=await request(`/api/admin/shop/automation/tasks/${encodeURIComponent(createdTask.id)}`,{
      method:'PATCH',
      headers:{'x-admin-key':adminKey},
      body:JSON.stringify({status:'done'}),
    });
    assert.equal(completedTask.body.task.status,'done');

    const unsubscribed=await request('/api/shop/account/marketing/unsubscribe',{method:'POST',headers:authHeaders});
    assert.equal(unsubscribed.body.marketingConsent,false);
    const profileAfterUnsubscribe=await request('/api/shop/account/profile',{headers:authHeaders});
    assert.equal(profileAfterUnsubscribe.body.customer.marketing_consent,false);


    const replay = await request('/api/shop/account/verify-otp', {
      method:'POST',
      body:JSON.stringify({phone:createdOrder.phone,code:requestOtp.body.debugCode}),
      allowError:true,
    });
    assert.equal(replay.response.status,401);
  });

  await t.test('cart recovery consent does not imply marketing consent', async () => {
    const phone = `7700${String(Date.now()).slice(-7)}`;
    const accessToken = randomBytes(32).toString('hex');
    const created = await request('/api/shop/orders', {
      method: 'POST',
      headers: { 'idempotency-key': `integration-consent:${randomBytes(12).toString('hex')}` },
      body: JSON.stringify({
        customerAccessToken: accessToken,
        customerName: 'Recovery Consent Test',
        phone,
        city: 'Almaty',
        deliveryMethod: 'pickup',
        marketingConsent: false,
        source: 'integration-test',
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
    });
    assert.equal(created.body.success, true);

    const otp = await request('/api/shop/account/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
    assert.equal(otp.response.status, 202);
    assert.match(otp.body.debugCode, /^\d{6}$/);
    const verified = await request('/api/shop/account/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, code: otp.body.debugCode }),
    });
    assert.equal(verified.body.success, true);
    const authHeaders = { Authorization: `Bearer ${verified.body.customerAccessToken}` };

    const sessionId = `integration_consent_${randomBytes(8).toString('hex')}`;
    await request('/api/shop/cart', { method: 'POST', body: JSON.stringify({ sessionId }) });
    await request('/api/shop/cart/items', {
      method: 'POST',
      body: JSON.stringify({ sessionId, productId: selectedProduct.slug, quantity: 1 }),
    });
    const recovery = await request('/api/shop/cart/recovery-contact', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ sessionId, consent: true }),
    });
    assert.equal(recovery.body.success, true);

    const profile = await request('/api/shop/account/profile', { headers: authHeaders });
    assert.equal(profile.body.customer.marketing_consent, false);
  });

  await t.test('order tracking requires the per-order tracking secret', async () => {
    const valid = await request(`/api/shop/orders/${encodeURIComponent(createdOrder.id)}/track?token=${encodeURIComponent(customerAccessToken)}`);
    assert.equal(valid.body.success, true);
    assert.equal(valid.body.order.id, createdOrder.id);

    assertSafeIntegrationTarget();
    const invalid = await fetch(
      `${backendUrl}/api/shop/orders/${encodeURIComponent(createdOrder.id)}/track?token=${randomBytes(32).toString('hex')}`,
      { signal: AbortSignal.timeout(30_000) },
    );
    assert.equal(invalid.status, 404);
  });

  await t.test('order notification is recorded as sent by isolated Telegram dry-run', async () => {
    const { body } = await request('/api/admin/shop/notifications', {
      headers: { 'x-admin-key': adminKey },
    });
    const notification = body.items.find((item) => item.aggregate_id === createdOrder.id && item.event_type === 'order.created');
    assert.ok(notification, 'Expected an order-created outbox event');
    assert.equal(notification.status, 'sent');
    assert.ok(Number(notification.attempts) >= 1);
  });

  await t.test('checkout idempotency returns the same order and per-order token', async () => {
    const { body } = await request('/api/shop/orders', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: JSON.stringify({
        sessionId: 'integration-idempotency-retry',
        customerAccessToken,
        customerName: 'Commerce Integration Test',
        phone: '77000000000',
        items: [{ productId: selectedProduct.slug, quantity: 1 }],
      }),
    });

    assert.equal(body.success, true);
    assert.equal(body.duplicate, true);
    assert.equal(body.order.id, createdOrder.id);
    assert.equal(body.customerAccessToken, customerAccessToken);
  });

  await t.test('local order remains linked to the same Vendure order', async () => {
    const { body } = await request(`/api/admin/shop/orders/${encodeURIComponent(createdOrder.id)}/commerce`, {
      headers: { 'x-admin-key': adminKey },
    });

    assert.equal(body.success, true);
    assert.equal(body.vendure.ok, true);
    assert.equal(String(body.vendure.order.id), String(createdOrder.vendureOrderId));
    assert.equal(body.vendure.order.code, createdOrder.vendureOrderCode);
    assert.equal(body.vendure.order.state, createdOrder.vendureOrderState);
    assert.equal(body.vendure.order.customFields.localOrderId, createdOrder.id);
    assert.equal(Number(body.vendure.order.totalWithTax) / 100, createdOrder.totalAmount, 'Vendure order totals use minor units and match the local KZT total');
  });

  await t.test('Vendure products can be synchronized back to OpenSearch', async () => {
    const { response, body } = await request('/api/admin/integrations/vendure/sync-products', {
      method: 'POST',
      timeoutMs: 90_000,
      headers: { 'x-admin-key': adminKey },
    });

    assert.equal(response.status, 202);
    assert.equal(body.success, true);
    assert.equal(body.source, 'vendure');
    assert.ok(body.total > 0);

    const refreshed = await request(`/api/shop/search?q=${encodeURIComponent(selectedProduct.sku)}&limit=10`);
    assert.ok(refreshed.body.items.some((item) => item.sku === selectedProduct.sku));
  });

  t.diagnostic(`Created local order ${createdOrder.id}`);
  t.diagnostic(`Created Vendure order ${createdOrder.vendureOrderCode} (${createdOrder.vendureOrderState})`);
});
