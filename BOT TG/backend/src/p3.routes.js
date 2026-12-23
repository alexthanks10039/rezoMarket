import { Router } from 'express';
import { randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { pool, quoteCheckout } from './shop/db.js';
import { requireAdminKey } from './modules/shared/admin-auth.js';
import { sendOwnerShopNotification } from './telegram.service.js';
import { shopOrderKeyboard } from './bot-ui.service.js';
import { quoteVendureCheckout, createVendureDraftOrderFromShopOrder } from './modules/integrations/vendure/vendure.order.service.js';

export const p3Router = Router();
const id = (prefix) => `${prefix}_${Date.now()}_${randomBytes(5).toString('hex')}`;
const normalizePhone = (value) => String(value || '').replace(/[^0-9]/g, '');
const isValidPhone = (value) => {
  const phone = String(value || '').trim();
  if (!phone || phone.length > 24 || !/^\+?[0-9\s().-]+$/.test(phone)) return false;
  const digits = normalizePhone(phone);
  return digits.length >= 8 && digits.length <= 15;
};
const hashToken = (value) => createHash('sha256').update(value).digest('hex');

const otpHash = (phoneNormalized, code) => {
  const secret = String(process.env.OTP_SECRET || '');
  if (!secret || secret.length < 32) throw new Error('OTP_SECRET must contain at least 32 characters');
  return createHash('sha256').update(`${phoneNormalized}:${code}:${secret}`).digest('hex');
};
const sendPhoneOtp = async (phone, code) => {
  if (process.env.INTEGRATION_ENVIRONMENT === 'isolated' && process.env.SMS_DRY_RUN === 'true'
      && process.env.INTEGRATION_DATABASE_ISOLATED === 'true') return { dryRun:true };
  const endpoint = String(process.env.SMS_API_URL || '').trim();
  const token = String(process.env.SMS_API_TOKEN || '').trim();
  if (!endpoint || !token) throw new Error('SMS provider is not configured');
  const response = await fetch(endpoint, {
    method:'POST',
    headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},
    body:JSON.stringify({to:phone,message:`REZO MARKET: код подтверждения ${code}. Никому его не сообщайте.`}),
    signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`SMS provider returned HTTP ${response.status}`);
  return { sent:true };
};

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);

const getVerifiedCustomerId = async (req) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i,'').trim();
  if (token.length < 32) return null;
  const result = await pool.query(
    `SELECT t.customer_id FROM shop_customer_access_tokens t
     JOIN shop_customers c ON c.id=t.customer_id
     WHERE t.token_hash=$1 AND t.scope='customer' AND c.phone_verified_at IS NOT NULL
       AND t.revoked_at IS NULL AND t.expires_at>now()
     ORDER BY t.created_at DESC LIMIT 1`,
    [hashToken(token)]
  );
  return result.rows[0]?.customer_id || null;
};

const mapOrder = (row, items = []) => {
  const metadata = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
    ? row.metadata
    : {};
  return {
    id: row.id, customerName: row.customer_name, phone: row.phone, email: row.email,
    city: row.city, address: row.address, contactMethod: row.contact_method,
    deliveryMethod: row.delivery_method, comment: row.comment, status: row.status,
    currency: row.currency, totalAmount: Number(row.total_amount), source: row.source,
    vendureOrderId: metadata.vendureOrderId || null,
    vendureOrderCode: metadata.vendureOrderCode || null,
    vendureOrderState: metadata.vendureOrderState || null,
    vendureCurrencyCode: metadata.vendureCurrencyCode || null,
    vendureTotalWithTax: metadata.vendureTotalWithTax == null ? null : Number(metadata.vendureTotalWithTax),
    createdAt: row.created_at, updatedAt: row.updated_at, items,
  };
};

const loadOrder = async (client, orderId) => {
  const result = await client.query('SELECT * FROM shop_orders WHERE id=$1', [orderId]);
  if (!result.rows[0]) return null;
  const items = await client.query(
    `SELECT i.id,i.product_id AS "productId",i.title,i.sku,i.unit_price AS "unitPrice",i.quantity,i.metadata,p.slug
     FROM shop_order_items i LEFT JOIN shop_products p ON p.id=i.product_id
     WHERE i.order_id=$1 ORDER BY i.id`,
    [orderId]
  );
  return mapOrder(result.rows[0], items.rows.map(x => ({ ...x, unitPrice: Number(x.unitPrice), quantity: Number(x.quantity) })));
};

const enqueue = async (client, eventType, aggregateId, payload) => {
  await client.query(
    "INSERT INTO shop_notification_outbox(id,event_type,aggregate_id,channel,payload) VALUES($1,$2,$3,'telegram',$4::jsonb) ON CONFLICT(event_type,aggregate_id,channel) DO NOTHING",
    [id('notify'), eventType, aggregateId, JSON.stringify(payload)]
  );
};

const deliverNotification = async (outboxId) => {
  const client = await pool.connect();
  let row;
  try {
    await client.query('BEGIN');
    const claimed = await client.query(
      "SELECT * FROM shop_notification_outbox WHERE id=$1 AND (status IN ('pending','failed') OR (status='processing' AND updated_at<now()-interval '10 minutes')) AND next_attempt_at<=now() FOR UPDATE SKIP LOCKED",
      [outboxId]
    );
    if (!claimed.rows[0]) { await client.query('COMMIT'); return false; }
    row = claimed.rows[0];
    await client.query("UPDATE shop_notification_outbox SET status='processing',attempts=attempts+1,updated_at=now() WHERE id=$1", [outboxId]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }

  try {
    const payload = row.payload || {};
    await sendOwnerShopNotification({ text: payload.text || 'Новое событие REZO MARKET', replyMarkup:payload.replyMarkup });
    await pool.query("UPDATE shop_notification_outbox SET status='sent',sent_at=now(),last_error=NULL,updated_at=now() WHERE id=$1", [outboxId]);
    return true;
  } catch (error) {
    const delayMinutes = Math.min(360, 2 ** Math.min(Number(row.attempts) + 1, 8));
    await pool.query(
      "UPDATE shop_notification_outbox SET status='failed',last_error=$2,next_attempt_at=now()+($3::text || ' minutes')::interval,updated_at=now() WHERE id=$1",
      [outboxId, clean(error.message, 1000), delayMinutes]
    );
    return false;
  }
};

p3Router.post('/api/shop/cart/recovery-contact', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Cart recovery unavailable'});
  const sessionId=clean(req.body?.sessionId,160);
  const customerId=await getVerifiedCustomerId(req);
  if (!sessionId || !customerId) return res.status(401).json({success:false,message:'Войдите в подтверждённый личный кабинет'});
  if (req.body?.consent !== true) return res.status(400).json({success:false,message:'Для напоминания необходимо явное согласие'});
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const customer=await client.query(
      'SELECT id,phone FROM shop_customers WHERE id=$1 AND phone_verified_at IS NOT NULL FOR UPDATE',
      [customerId]
    );
    if (!customer.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(403).json({success:false,message:'Подтвердите телефон в личном кабинете'});
    }
    const cart=await client.query(
      `UPDATE shop_carts SET customer_id=$2,recovery_contact_phone=$3,recovery_state='eligible',
         recovery_consent_at=now(),recovery_task_created_at=NULL,updated_at=now()
       WHERE session_id=$1 AND EXISTS (SELECT 1 FROM shop_cart_items WHERE session_id=$1)
       RETURNING session_id`,
      [sessionId,customer.rows[0].id,customer.rows[0].phone]
    );
    if (!cart.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({success:false,message:'Корзина не найдена или пуста'});
    }
    await client.query('COMMIT');
    return res.json({success:true,message:'Корзина сохранена. Если вы не завершите заказ, менеджер получит задачу связаться с вами.'});
  } catch(error) {
    await client.query('ROLLBACK');
    console.error('[p3.cart.recovery_contact]',error);
    return res.status(503).json({success:false,message:'Не удалось сохранить корзину'});
  } finally {
    client.release();
  }
});

p3Router.post('/api/shop/orders', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false, message:'Order database is not configured' });
  const body = req.body || {};
  const customerName = clean(body.customerName, 80);
  const phone = String(body.phone ?? '').trim();
  const phoneNormalized = normalizePhone(phone);
  const email = String(body.email ?? '').trim();
  const city = String(body.city ?? '').trim();
  const address = String(body.address ?? '').trim();
  const comment = String(body.comment ?? '').trim();
  const items = Array.isArray(body.items) ? body.items : [];
  if (customerName.length < 2 || String(body.customerName ?? '').trim().length > 80
      || !isValidPhone(phone) || email.length > 254
      || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      || city.length > 100 || address.length > 250 || comment.length > 1000 || !items.length) {
    return res.status(400).json({ success:false, message:'Проверьте имя, телефон, email и длину адресных полей' });
  }
  const idempotencyKey = clean(req.headers['idempotency-key'] || body.idempotencyKey, 128) || id('checkout');
  let quote;
  let quotedItems;
  try {
    const vendureQuote = await quoteVendureCheckout({ items });
    quote = vendureQuote?.source === 'vendure' ? vendureQuote : await quoteCheckout(items);
    if (!quote?.ok) {
      return res.status(409).json({ success:false, message:'Состав, цена или наличие товаров изменились. Обновите корзину.', quote });
    }

    // Local order items must reference shop_products.id. Vendure product/variant IDs
    // belong to a separate ID space and are stored only in item metadata.
    const mappedItems = await Promise.all(quote.lines.map(async (line) => {
      const localIdCandidate = quote.source === 'vendure' ? null : line.productId;
      const localProduct = await pool.query(
        `SELECT id FROM shop_products
         WHERE is_active=true AND is_demo=false
           AND COALESCE(publication_status,'published')='published'
           AND (($1::text IS NOT NULL AND id=$1)
             OR ($2::text IS NOT NULL AND slug=$2)
             OR ($3::text IS NOT NULL AND sku=$3))
         LIMIT 1`,
        [localIdCandidate, line.productSlug || line.slug || null, line.sku || null]
      );
      return { line, localProductId: localProduct.rows[0]?.id || null };
    }));
    const unmapped = mappedItems.filter((entry) => !entry.localProductId);
    if (unmapped.length) {
      return res.status(409).json({
        success:false,
        message:'Некоторые товары больше не связаны с локальным каталогом. Обновите корзину или обратитесь к менеджеру.',
        unavailable:unmapped.map(({line})=>({productId:line.productId,slug:line.productSlug,sku:line.sku,title:line.title,reason:'local_product_mapping_missing'})),
      });
    }
    quotedItems = mappedItems.map(({line,localProductId}) => ({
      productId: localProductId,
      vendureProductId: quote.source === 'vendure' ? line.productId : null,
      vendureVariantId: quote.source === 'vendure' ? line.variantId : null,
      slug: line.productSlug || line.slug || null,
      title: line.title,
      sku: line.sku,
      price: Number(line.unitPrice),
      quantity: Number(line.quantity),
    }));
  } catch (error) {
    console.error('[p3.checkout.quote_error]', error);
    return res.status(503).json({
      success:false,
      message:'Не удалось проверить цены и наличие. Заказ не создан, корзина сохранена. Попробуйте ещё раз.',
    });
  }

  const customerId = id('customer');
  const orderId = id('order');
  // The storefront creates a random per-checkout secret and keeps it for idempotent retries.
  // It is scoped to this order only; it never grants access to all orders sharing a phone.
  const suppliedAccessToken = clean(body.customerAccessToken, 256);
  const accessToken = suppliedAccessToken.length >= 32 ? suppliedAccessToken : randomBytes(32).toString('base64url');
  const accessTokenHash = hashToken(accessToken);
  const outboxId = id('notify');
  const total = Number(quote.totalWithTax);
  const client = await pool.connect();
  let order;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[idempotencyKey]);
    const duplicate = await client.query('SELECT * FROM shop_orders WHERE idempotency_key=$1 LIMIT 1', [idempotencyKey]);
    if (duplicate.rows[0]) {
      const storedHash = String(duplicate.rows[0].tracking_token_hash || '');
      const suppliedHash = suppliedAccessToken.length >= 32 ? hashToken(suppliedAccessToken) : '';
      const tokenMatches = /^[a-f0-9]{64}$/i.test(storedHash)
        && /^[a-f0-9]{64}$/i.test(suppliedHash)
        && timingSafeEqual(Buffer.from(storedHash, 'hex'), Buffer.from(suppliedHash, 'hex'));
      if (!tokenMatches) {
        await client.query('COMMIT');
        return res.status(409).json({
          success:false,
          message:'Ключ идемпотентности уже использован. Для просмотра заказа используйте выданную ссылку или токен доступа.',
        });
      }
      order = await loadOrder(client, duplicate.rows[0].id);
      await client.query('COMMIT');
      return res.status(200).json({ success:true, order, duplicate:true, customerAccessToken:suppliedAccessToken });
    }
    const customer = await client.query(
      `INSERT INTO shop_customers(id,full_name,phone,phone_normalized,email,city,preferred_contact,total_orders,total_spent,last_order_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,1,$8,now())
       ON CONFLICT(phone_normalized) DO UPDATE SET full_name=EXCLUDED.full_name,phone=EXCLUDED.phone,
       email=COALESCE(EXCLUDED.email,shop_customers.email),city=COALESCE(EXCLUDED.city,shop_customers.city),
       preferred_contact=COALESCE(EXCLUDED.preferred_contact,shop_customers.preferred_contact),
       total_orders=shop_customers.total_orders+1,total_spent=shop_customers.total_spent+EXCLUDED.total_spent,
       last_order_at=now(),updated_at=now()
       RETURNING id`,
      [customerId, customerName, phone, phoneNormalized, email || null,
       clean(city, 100) || null, clean(body.contactMethod, 30) || null, total]
    );
    const actualCustomerId = customer.rows[0].id;
    if (body.marketingConsent === true) {
      await client.query(
        `UPDATE shop_customers
         SET marketing_consent = marketing_consent OR (phone_verified_at IS NOT NULL AND marketing_unsubscribed_at IS NULL),
             marketing_consent_pending_at = CASE WHEN phone_verified_at IS NULL THEN COALESCE(marketing_consent_pending_at,now()) ELSE marketing_consent_pending_at END,
             marketing_consent_at = CASE WHEN phone_verified_at IS NOT NULL AND marketing_unsubscribed_at IS NULL THEN COALESCE(marketing_consent_at,now()) ELSE marketing_consent_at END,
             marketing_consent_source = COALESCE(marketing_consent_source,'checkout'),
             updated_at=now()
         WHERE id=$1`,[actualCustomerId]
      );
    }
    await client.query(
      `INSERT INTO shop_orders(id,customer_id,customer_name,phone,email,city,address,contact_method,delivery_method,delivery,comment,status,currency,total_amount,source,metadata,idempotency_key,tracking_token_hash)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,'new',$11,$12,$13,$14::jsonb,$15,$16)`,
      [orderId, actualCustomerId, customerName, phone, email||null,
       clean(city,100)||null, clean(address,250)||null, clean(body.contactMethod,30)||null,
       clean(body.deliveryMethod,50)||'manager', clean(comment,1000)||null,
       quote.currencyCode || 'KZT', total, clean(body.source,80)||'website',
       JSON.stringify({ sessionId:clean(body.sessionId,160)||null, checkoutSource:'p3', quoteSource:quote.source }),
       idempotencyKey, accessTokenHash]
    );
    await client.query(
      `INSERT INTO shop_customer_access_tokens(id,customer_id,order_id,token_hash,expires_at)
       VALUES($1,$2,$3,$4,now()+interval '180 days')`,
      [id('access'), actualCustomerId, orderId, accessTokenHash]
    );
    for (const item of quotedItems) {
      await client.query(
        'INSERT INTO shop_order_items(order_id,product_id,title,sku,unit_price,quantity,metadata) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',
        [orderId,item.productId,item.title,item.sku||null,item.price,item.quantity,JSON.stringify({slug:item.slug||null,vendureProductId:item.vendureProductId||null,vendureVariantId:item.vendureVariantId||null,quoteSource:quote.source||null})]
      );
    }
    const notificationText = [
      '🛍 Новый заказ REZO MARKET',
      `Заказ: ${orderId}`,
      `Клиент: ${customerName}`,
      `Телефон: ${phone}`,
      `Получение: ${clean(body.deliveryMethod,50)||'уточнить'}`,
      `Город: ${clean(city,100)||'не указан'}`,
      ...quotedItems.map(item => `• ${item.title} × ${item.quantity} — ${item.price.toLocaleString('ru-RU')} ₸`),
      `Итого: ${total.toLocaleString('ru-RU')} ${quote.currencyCode || 'KZT'}`,
      clean(comment,1000) ? `Комментарий: ${clean(comment,1000)}` : '',
    ].filter(Boolean).join('\n');
    await enqueue(client, 'order.created', orderId, { text:notificationText, replyMarkup:shopOrderKeyboard(orderId) });
    order = await loadOrder(client, orderId);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[p3.checkout.persistence]', error);
    return res.status(503).json({ success:false, message:'Не удалось сохранить заказ. Корзина не очищена.' });
  } finally { client.release(); }

  let vendure = { ok:false, skipped:true, reason:'Vendure quote unavailable' };
  if (quote.source === 'vendure') {
    try {
      vendure = await createVendureDraftOrderFromShopOrder({
        ...order,
        items: quotedItems.map(item => ({ ...item, price:item.price, productId:item.productId, slug:item.slug })),
      });
      if (vendure.ok && vendure.order) {
        const vendureMetadata = {
          vendureOrderId: vendure.order.id,
          vendureOrderCode: vendure.order.code,
          vendureOrderState: vendure.order.state,
          vendureCurrencyCode: vendure.order.currencyCode || vendure.quote?.currencyCode || quote.currencyCode || null,
          vendureTotalWithTax: vendure.order.totalWithTax == null ? null : Number(vendure.order.totalWithTax),
        };
        await pool.query(
          "UPDATE shop_orders SET metadata=metadata || $2::jsonb,updated_at=now() WHERE id=$1",
          [orderId, JSON.stringify(vendureMetadata)]
        );
        Object.assign(order, vendureMetadata);
      }
    } catch (error) {
      console.error('[p3.checkout.vendure_sync]', error);
      vendure = { ok:false, error:clean(error.message,1000) };
    }
  }

  const outbox = await pool.query("SELECT id FROM shop_notification_outbox WHERE aggregate_id=$1 AND event_type='order.created' AND channel='telegram' LIMIT 1", [orderId]);
  const telegramSent = outbox.rows[0] ? await deliverNotification(outbox.rows[0].id) : false;
  if (body.sessionId) {
    await pool.query("UPDATE shop_carts SET recovery_state='converted',updated_at=now() WHERE session_id=$1", [clean(body.sessionId,160)]);
    await pool.query('DELETE FROM shop_cart_items WHERE session_id=$1', [clean(body.sessionId,160)]);
  }
  return res.status(201).json({
    success:true, order, quote,
    customerAccessToken:accessToken,
    account:{ accessToken, expiresInDays:180 },
    notifications:{ telegram:telegramSent?'sent':'queued' },
    vendure,
  });
});

p3Router.post('/api/shop/selection-request', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Selection request storage unavailable'});
  const body=req.body||{};
  const name=clean(body.name,80), phone=String(body.phone ?? '').trim(), message=clean(body.message,2000);
  const applianceModel=clean(body.applianceModel,200), partSize=clean(body.partSize,200), comment=clean(body.comment,1000);
  if (name.length < 2 || String(body.name ?? '').trim().length > 80 || !isValidPhone(phone)
      || String(body.message ?? '').length > 2000 || String(body.applianceModel ?? '').length > 200
      || String(body.partSize ?? '').length > 200 || String(body.comment ?? '').length > 1000
      || !(message||applianceModel||partSize)) {
    return res.status(400).json({success:false,message:'Укажите имя, корректный телефон и параметры для подбора'});
  }
  const requestId=id('selection');
  const notificationText=[
    '🧩 Новая заявка на подбор REZO MARKET',
    `Заявка: ${requestId}`,
    `Клиент: ${name}`,
    `Телефон: ${phone}`,
    applianceModel?`Модель: ${applianceModel}`:'',
    partSize?`Размер: ${partSize}`:'',
    message?`Запрос: ${message}`:'',
    comment?`Комментарий: ${comment}`:'',
  ].filter(Boolean).join('\n');
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      "INSERT INTO product_selection_requests(id,name,phone,message,appliance_model,part_size,status,source,metadata) VALUES($1,$2,$3,$4,$5,$6,'new','website',$7::jsonb)",
      [requestId,name,phone,message||comment||null,applianceModel||null,partSize||null,JSON.stringify({comment})]
    );
    await enqueue(client,'selection.created',requestId,{text:notificationText});
    await client.query('COMMIT');
  } catch(error) {
    await client.query('ROLLBACK');
    console.error('[p3.selection.persistence]',error);
    return res.status(503).json({success:false,message:'Не удалось сохранить заявку'});
  } finally { client.release(); }
  const queued=await pool.query("SELECT id FROM shop_notification_outbox WHERE aggregate_id=$1 AND event_type='selection.created' AND channel='telegram' LIMIT 1",[requestId]);
  const sent=queued.rows[0]?await deliverNotification(queued.rows[0].id):false;
  res.status(201).json({success:true,selection:{id:requestId,name,phone,message,applianceModel,partSize,status:'new'},notification:sent?'sent':'queued'});
});


p3Router.post('/api/shop/account/request-otp', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account verification unavailable'});
  const phone = String(req.body?.phone ?? '').trim();
  const phoneNormalized = normalizePhone(phone);
  if (!isValidPhone(phone)) return res.status(400).json({success:false,message:'Укажите корректный номер телефона (от 8 до 15 цифр)'});
  const secret = String(process.env.OTP_SECRET || '');
  if (secret.length < 32) return res.status(503).json({success:false,message:'Phone verification is not configured'});
  const smsDryRun = process.env.INTEGRATION_ENVIRONMENT === 'isolated' && process.env.SMS_DRY_RUN === 'true' && process.env.INTEGRATION_DATABASE_ISOLATED === 'true';
  if (!smsDryRun && (!String(process.env.SMS_API_URL || '').trim() || !String(process.env.SMS_API_TOKEN || '').trim())) {
    return res.status(503).json({success:false,message:'Phone verification is not configured'});
  }
  const customer = await pool.query('SELECT id FROM shop_customers WHERE phone_normalized=$1 LIMIT 1',[phoneNormalized]);
  // Same response for known and unknown contacts prevents customer enumeration.
  if (!customer.rows[0]) return res.status(202).json({success:true,message:'Если номер связан с заказами, код будет отправлен.'});
  const code = String(randomInt(0,1000000)).padStart(6,'0');
  const challengeId = id('otp');
  const challengeClient = await pool.connect();
  try {
    await challengeClient.query('BEGIN');
    await challengeClient.query('SELECT pg_advisory_xact_lock(hashtext($1))',[phoneNormalized]);
    const recent = await challengeClient.query(
      "SELECT COUNT(*)::int AS total FROM shop_customer_otp_challenges WHERE phone_normalized=$1 AND created_at>now()-interval '15 minutes'",
      [phoneNormalized]
    );
    if (Number(recent.rows[0]?.total || 0) >= 3) {
      await challengeClient.query('ROLLBACK');
      return res.status(429).json({success:false,message:'Слишком много запросов. Попробуйте позже.'});
    }
    await challengeClient.query(
      "INSERT INTO shop_customer_otp_challenges(id,customer_id,phone_normalized,code_hash,expires_at) VALUES($1,$2,$3,$4,now()+interval '5 minutes')",
      [challengeId,customer.rows[0].id,phoneNormalized,otpHash(phoneNormalized,code)]
    );
    await challengeClient.query('COMMIT');
  } catch(error) {
    await challengeClient.query('ROLLBACK');
    console.error('[p3.otp.request]',error.message);
    return res.status(503).json({success:false,message:'Не удалось создать код. Попробуйте позже.'});
  } finally { challengeClient.release(); }
  try {
    await sendPhoneOtp(phone,code);
  } catch (error) {
    await pool.query('DELETE FROM shop_customer_otp_challenges WHERE id=$1',[challengeId]);
    console.error('[p3.otp.delivery_failed]',error.message);
    return res.status(202).json({success:true,message:'Если номер связан с заказами, код будет отправлен.'});
  }
  const response = {success:true,message:'Если номер связан с заказами, код будет отправлен.'};
  if (process.env.INTEGRATION_ENVIRONMENT === 'isolated' && process.env.SMS_DRY_RUN === 'true' && process.env.INTEGRATION_DATABASE_ISOLATED === 'true') response.debugCode = code;
  return res.status(202).json(response);
});

p3Router.post('/api/shop/account/verify-otp', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account verification unavailable'});
  const phone = String(req.body?.phone ?? '').trim();
  const phoneNormalized = normalizePhone(phone);
  const code = clean(req.body?.code,6);
  if (!isValidPhone(phone) || !/^\d{6}$/.test(code)) return res.status(400).json({success:false,message:'Проверьте номер и шестизначный код'});
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const challenge = await client.query(
      `SELECT * FROM shop_customer_otp_challenges
       WHERE phone_normalized=$1 AND consumed_at IS NULL AND expires_at>now()
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,[phoneNormalized]
    );
    if (!challenge.rows[0] || Number(challenge.rows[0].attempts)>=5) {
      await client.query('COMMIT');
      return res.status(401).json({success:false,message:'Код неверный или истёк'});
    }
    const expected = Buffer.from(challenge.rows[0].code_hash);
    const supplied = Buffer.from(otpHash(phoneNormalized,code));
    if (expected.length!==supplied.length || !timingSafeEqual(expected,supplied)) {
      await client.query('UPDATE shop_customer_otp_challenges SET attempts=attempts+1 WHERE id=$1',[challenge.rows[0].id]);
      await client.query('COMMIT');
      return res.status(401).json({success:false,message:'Код неверный или истёк'});
    }
    await client.query('UPDATE shop_customer_otp_challenges SET consumed_at=now() WHERE id=$1',[challenge.rows[0].id]);
    await client.query(`UPDATE shop_customers SET phone_verified_at=now(),marketing_consent=CASE WHEN marketing_consent_pending_at IS NOT NULL AND marketing_unsubscribed_at IS NULL THEN true ELSE marketing_consent END,marketing_consent_at=CASE WHEN marketing_consent_pending_at IS NOT NULL AND marketing_unsubscribed_at IS NULL THEN COALESCE(marketing_consent_at,now()) ELSE marketing_consent_at END,updated_at=now() WHERE id=$1`,[challenge.rows[0].customer_id]);
    const accessToken = randomBytes(32).toString('hex');
    await client.query(
      "INSERT INTO shop_customer_access_tokens(id,customer_id,order_id,token_hash,expires_at,scope) VALUES($1,$2,NULL,$3,now()+interval '30 days','customer')",
      [id('access'),challenge.rows[0].customer_id,hashToken(accessToken)]
    );
    await client.query('COMMIT');
    return res.json({success:true,customerAccessToken:accessToken,expiresIn:2592000});
  } catch(error) {
    await client.query('ROLLBACK');
    console.error('[p3.otp.verify]',error.message);
    return res.status(503).json({success:false,message:'Не удалось подтвердить номер. Попробуйте позже.'});
  } finally { client.release(); }
});


p3Router.post('/api/shop/account/marketing/unsubscribe', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Настройки недоступны'});
  const customerId=await getVerifiedCustomerId(req);
  if (!customerId) return res.status(401).json({success:false,message:'Подтвердите номер телефона'});
  await pool.query('UPDATE shop_customers SET marketing_consent=false,marketing_unsubscribed_at=now(),updated_at=now() WHERE id=$1',[customerId]);
  return res.json({success:true,marketingConsent:false});
});

p3Router.get('/api/shop/account/profile', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account storage unavailable'});
  const customerId = await getVerifiedCustomerId(req);
  if (!customerId) return res.status(401).json({success:false,message:'Подтвердите номер телефона'});
  const [customer,addresses,favorites] = await Promise.all([
    pool.query('SELECT id,full_name AS name,phone,email,city,preferred_contact,marketing_consent FROM shop_customers WHERE id=$1',[customerId]),
    pool.query('SELECT id,label,recipient_name,phone,city,address,postal_code,is_default,created_at FROM shop_customer_addresses WHERE customer_id=$1 ORDER BY is_default DESC,created_at DESC',[customerId]),
    pool.query(
      `SELECT f.id,p.id AS product_id,p.slug,p.title,p.sku,l.price,l.currency,p.images,f.created_at
       FROM shop_customer_favorites f JOIN shop_products p ON p.id=f.product_id
       LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website'
       WHERE f.customer_id=$1 ORDER BY f.created_at DESC`,[customerId]
    ),
  ]);
  return res.json({success:true,customer:customer.rows[0],addresses:addresses.rows,favorites:favorites.rows});
});

p3Router.post('/api/shop/account/addresses', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account storage unavailable'});
  const customerId = await getVerifiedCustomerId(req);
  if (!customerId) return res.status(401).json({success:false,message:'Подтвердите номер телефона'});
  const body=req.body||{};
  const recipientName=clean(body.recipientName,80), phone=String(body.phone ?? '').trim();
  const city=clean(body.city,100), address=clean(body.address,250);
  if (recipientName.length < 2 || String(body.recipientName ?? '').trim().length > 80
      || !isValidPhone(phone) || String(body.city ?? '').trim().length < 2 || String(body.city ?? '').trim().length > 100
      || String(body.address ?? '').trim().length < 5 || String(body.address ?? '').trim().length > 250) {
    return res.status(400).json({success:false,message:'Проверьте получателя, телефон, город и адрес'});
  }
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const isDefault=body.isDefault===true;
    if (isDefault) await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[customerId]);
    if (isDefault) await client.query('UPDATE shop_customer_addresses SET is_default=false,updated_at=now() WHERE customer_id=$1',[customerId]);
    const result=await client.query(
      `INSERT INTO shop_customer_addresses(id,customer_id,label,recipient_name,phone,city,address,postal_code,is_default)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,label,recipient_name,phone,city,address,postal_code,is_default,created_at`,
      [id('address'),customerId,clean(body.label,80)||'Адрес',recipientName,phone,city,address,clean(body.postalCode,20)||null,isDefault]
    );
    await client.query('COMMIT');
    return res.status(201).json({success:true,address:result.rows[0]});
  } catch(error) {
    await client.query('ROLLBACK');
    console.error('[p3.account.address]',error.message);
    return res.status(503).json({success:false,message:'Не удалось сохранить адрес'});
  } finally { client.release(); }
});

p3Router.delete('/api/shop/account/addresses/:id', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account storage unavailable'});
  const customerId=await getVerifiedCustomerId(req);
  if (!customerId) return res.status(401).json({success:false,message:'Подтвердите номер телефона'});
  const result=await pool.query('DELETE FROM shop_customer_addresses WHERE id=$1 AND customer_id=$2 RETURNING id',[req.params.id,customerId]);
  if (!result.rowCount) return res.status(404).json({success:false,message:'Адрес не найден'});
  return res.json({success:true});
});

p3Router.post('/api/shop/account/favorites', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account storage unavailable'});
  const customerId=await getVerifiedCustomerId(req);
  if (!customerId) return res.status(401).json({success:false,message:'Подтвердите номер телефона'});
  const key=clean(req.body?.productId||req.body?.slug||req.body?.sku,180);
  if (!key) return res.status(400).json({success:false,message:'Укажите товар'});
  const product=await pool.query(
    `SELECT id,title,slug,sku FROM shop_products WHERE is_active=true AND is_demo=false
     AND COALESCE(publication_status,'published')='published'
     AND (id=$1 OR slug=$1 OR sku=$1 OR EXISTS (
       SELECT 1 FROM product_channel_listings l WHERE l.product_id=shop_products.id AND l.external_product_id=$1
     )) LIMIT 1`,[key]
  );
  if (!product.rows[0]) return res.status(404).json({success:false,message:'Товар не найден'});
  const result=await pool.query(
    `INSERT INTO shop_customer_favorites(id,customer_id,product_id) VALUES($1,$2,$3)
     ON CONFLICT(customer_id,product_id) DO UPDATE SET product_id=EXCLUDED.product_id
     RETURNING id,product_id`,[id('favorite'),customerId,product.rows[0].id]
  );
  return res.status(201).json({success:true,favorite:{...result.rows[0],title:product.rows[0].title,slug:product.rows[0].slug,sku:product.rows[0].sku}});
});

p3Router.delete('/api/shop/account/favorites/:id', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Account storage unavailable'});
  const customerId=await getVerifiedCustomerId(req);
  if (!customerId) return res.status(401).json({success:false,message:'Подтвердите номер телефона'});
  const result=await pool.query('DELETE FROM shop_customer_favorites WHERE id=$1 AND customer_id=$2 RETURNING id',[req.params.id,customerId]);
  if (!result.rowCount) return res.status(404).json({success:false,message:'Избранное не найдено'});
  return res.json({success:true});
});

p3Router.get('/api/shop/account/orders', async (req,res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Account storage unavailable' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i,'').trim();
  if (token.length < 32) return res.status(401).json({ success:false,message:'Account token required' });
  const tokenRecord = await pool.query(
    `SELECT t.customer_id,t.order_id,t.scope FROM shop_customer_access_tokens t
     LEFT JOIN shop_customers c ON c.id=t.customer_id
     WHERE t.token_hash=$1 AND t.revoked_at IS NULL AND t.expires_at>now()
       AND (t.order_id IS NOT NULL OR (t.scope='customer' AND c.phone_verified_at IS NOT NULL))
     ORDER BY t.created_at DESC LIMIT 1`, [hashToken(token)]
  );
  if (!tokenRecord.rows[0]) return res.status(401).json({ success:false,message:'Account token is invalid or expired' });
  const orders = tokenRecord.rows[0].order_id
    ? await pool.query('SELECT * FROM shop_orders WHERE id=$1 AND customer_id=$2 LIMIT 1',[tokenRecord.rows[0].order_id,tokenRecord.rows[0].customer_id])
    : await pool.query('SELECT * FROM shop_orders WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 100',[tokenRecord.rows[0].customer_id]);
  if (!orders.rows[0]) return res.status(401).json({ success:false,message:'Account token is invalid or expired' });
  const items = await pool.query(
    `SELECT i.order_id,i.product_id,i.title,i.sku,i.unit_price,i.quantity,i.metadata,p.slug AS product_slug
     FROM shop_order_items i
     LEFT JOIN shop_products p ON p.id=i.product_id
     WHERE i.order_id = ANY($1::text[]) ORDER BY i.id`,
    [orders.rows.map((row) => row.id)]
  );
  const byOrder = new Map();
  for (const item of items.rows) {
    if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
    byOrder.get(item.order_id).push({ productId:item.product_id,slug:item.product_slug || item.metadata?.slug || null,title:item.title,sku:item.sku,unitPrice:Number(item.unit_price),quantity:item.quantity });
  }
  const order = orders.rows[0];
  const customer = tokenRecord.rows[0].order_id
    ? {name:order?.customer_name,phone:order?.phone,email:order?.email,city:order?.city}
    : (await pool.query('SELECT full_name AS name,phone,email,city FROM shop_customers WHERE id=$1',[tokenRecord.rows[0].customer_id])).rows[0];
  res.json({ success:true, customer, orders:orders.rows.map(row=>mapOrder(row,byOrder.get(row.id)||[])) });
});

p3Router.get('/api/shop/orders/:id/track', async (req,res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Order tracking unavailable' });
  const token = String(req.query.token || '').trim();
  if (token.length < 32) return res.status(401).json({ success:false,message:'Tracking token required' });
  const result = await pool.query('SELECT * FROM shop_orders WHERE id=$1 AND tracking_token_hash=$2 LIMIT 1',[req.params.id,hashToken(token)]);
  if (!result.rows[0]) return res.status(404).json({ success:false,message:'Заказ не найден' });
  const items = await pool.query('SELECT title,sku,unit_price,quantity FROM shop_order_items WHERE order_id=$1 ORDER BY id',[req.params.id]);
  res.json({ success:true,order:mapOrder(result.rows[0],items.rows.map(x=>({title:x.title,sku:x.sku,unitPrice:Number(x.unit_price),quantity:x.quantity}))) });
});

p3Router.get('/api/admin/shop/customers', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({ success:false,message:'CRM database unavailable' });
  const q = clean(req.query.q,120);
  const limit = Math.min(100,Math.max(1,Number(req.query.limit)||50));
  const result = await pool.query(
    `SELECT c.*,COUNT(o.id)::int AS order_count,COALESCE(SUM(o.total_amount),0)::numeric AS lifetime_value
     FROM shop_customers c LEFT JOIN shop_orders o ON o.customer_id=c.id
     WHERE ($1='' OR c.full_name ILIKE '%'||$1||'%' OR c.phone ILIKE '%'||$1||'%' OR COALESCE(c.email,'') ILIKE '%'||$1||'%')
     GROUP BY c.id ORDER BY c.last_order_at DESC NULLS LAST LIMIT $2`,[q,limit]
  );
  res.json({success:true,items:result.rows.map(x=>({...x,orderCount:Number(x.order_count),lifetimeValue:Number(x.lifetime_value)}))});
});

p3Router.get('/api/admin/shop/customers/:id', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'CRM database unavailable'});
  const customer = await pool.query('SELECT * FROM shop_customers WHERE id=$1',[req.params.id]);
  if (!customer.rows[0]) return res.status(404).json({success:false,message:'Customer not found'});
  const orders = await pool.query('SELECT * FROM shop_orders WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 100',[req.params.id]);
  const notes = await pool.query('SELECT * FROM shop_customer_notes WHERE customer_id=$1 ORDER BY created_at DESC',[req.params.id]);
  res.json({success:true,customer:customer.rows[0],orders:orders.rows,notes:notes.rows});
});

p3Router.patch('/api/admin/shop/customers/:id/manager', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'CRM database unavailable'});
  const managerId = clean(req.body?.managerId,160) || null;
  const result = await pool.query('UPDATE shop_customers SET manager_id=$1,updated_at=now() WHERE id=$2 RETURNING *',[managerId,req.params.id]);
  if (!result.rowCount) return res.status(404).json({success:false,message:'Customer not found'});
  res.json({success:true,customer:result.rows[0]});
});

p3Router.post('/api/admin/shop/customers/:id/notes', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'CRM database unavailable'});
  const body = clean(req.body?.body,3000);
  if (!body) return res.status(400).json({success:false,message:'Note text is required'});
  const note = {id:id('note'),customerId:req.params.id,body};
  const result = await pool.query('INSERT INTO shop_customer_notes(id,customer_id,body,created_by) VALUES($1,$2,$3,$4) RETURNING *',[note.id,note.customerId,note.body,req.adminRole||'manager']);
  res.status(201).json({success:true,note:result.rows[0]});
});


const isValidCronRequest = (req) => {
  const secret = String(process.env.CRON_SECRET || '');
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i,'').trim();
  if (!secret || !supplied) return false;
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer,suppliedBuffer);
};

p3Router.get('/api/internal/cron/shop-notifications', async (req,res) => {
  if (!isValidCronRequest(req)) return res.status(401).json({success:false,message:'Unauthorized'});
  if (!pool) return res.status(503).json({success:false,message:'Notification queue unavailable'});
  try {
    const due = await pool.query(
      "SELECT id FROM shop_notification_outbox WHERE (status IN ('pending','failed') OR (status='processing' AND updated_at<now()-interval '10 minutes')) AND next_attempt_at<=now() ORDER BY created_at LIMIT 25"
    );
    const results = [];
    for (const row of due.rows) results.push({id:row.id,sent:await deliverNotification(row.id)});
    return res.json({success:true,processed:results.length,sent:results.filter(x=>x.sent).length,failed:results.filter(x=>!x.sent).length});
  } catch(error) {
    console.error('[p3.notifications.cron]',error);
    return res.status(503).json({success:false,message:'Notification queue processing failed'});
  }
});

p3Router.get('/api/admin/shop/automation/segments', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'CRM database unavailable'});
  const result=await pool.query(
    `SELECT c.id,c.full_name,c.phone,c.email,c.total_orders,c.total_spent,c.last_order_at,
       c.marketing_consent,c.phone_verified_at,c.manager_id,
       CASE WHEN c.total_spent>=100000 THEN 'vip'
            WHEN c.last_order_at<now()-interval '90 days' THEN 'dormant'
            WHEN c.total_orders>1 THEN 'repeat'
            ELSE 'new' END AS segment
     FROM shop_customers c
     WHERE ($1='all' OR
       ($1='vip' AND c.total_spent>=100000) OR
       ($1='dormant' AND c.last_order_at<now()-interval '90 days') OR
       ($1='repeat' AND c.total_orders>1) OR
       ($1='new' AND c.total_orders<=1))
     ORDER BY c.last_order_at DESC NULLS LAST LIMIT 200`,
    [clean(req.query.segment,20)||'all']
  );
  return res.json({success:true,items:result.rows});
});

p3Router.get('/api/admin/shop/automation/tasks', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Task queue unavailable'});
  const status=clean(req.query.status,20)||'open';
  const result=await pool.query(
    `SELECT t.*,c.full_name AS customer_name,c.phone,o.status AS order_status
     FROM shop_manager_tasks t LEFT JOIN shop_customers c ON c.id=t.customer_id
     LEFT JOIN shop_orders o ON o.id=t.order_id
     WHERE ($1='all' OR t.status=$1) ORDER BY t.due_at,t.created_at DESC LIMIT 200`,
    [status]
  );
  return res.json({success:true,items:result.rows});
});

p3Router.patch('/api/admin/shop/automation/tasks/:id', requireAdminKey, async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Task queue unavailable'});
  const status=clean(req.body?.status,20);
  if (!['open','in_progress','done','cancelled'].includes(status)) return res.status(400).json({success:false,message:'Недопустимый статус задачи'});
  const result=await pool.query(
    'UPDATE shop_manager_tasks SET status=$1,assigned_manager_id=COALESCE($2,assigned_manager_id),updated_at=now() WHERE id=$3 RETURNING *',
    [status,clean(req.body?.managerId,160)||null,req.params.id]
  );
  if (!result.rowCount) return res.status(404).json({success:false,message:'Задача не найдена'});
  return res.json({success:true,task:result.rows[0]});
});

p3Router.get('/api/internal/cron/shop-automation', async (req,res) => {
  if (!isValidCronRequest(req)) return res.status(401).json({success:false,message:'Unauthorized'});
  if (!pool) return res.status(503).json({success:false,message:'Automation storage unavailable'});
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const configuredAbandonedHours=Number(process.env.SHOP_CART_ABANDONED_HOURS);
    const abandonedHours = process.env.INTEGRATION_ENVIRONMENT === 'isolated' && Number.isFinite(configuredAbandonedHours)
      ? Math.max(0,configuredAbandonedHours)
      : 24;
    const abandoned=await client.query(
      `WITH eligible AS (
         SELECT c.session_id,c.customer_id,c.updated_at
         FROM shop_carts c
         WHERE c.recovery_state='eligible' AND c.customer_id IS NOT NULL
           AND c.updated_at<now()-($1::text || ' hours')::interval
           AND EXISTS(SELECT 1 FROM shop_cart_items i WHERE i.session_id=c.session_id)
         ORDER BY c.updated_at FOR UPDATE SKIP LOCKED LIMIT 100
       ), inserted AS (
         INSERT INTO shop_manager_tasks(id,customer_id,cart_session_id,task_type,title,description,due_at,dedupe_key)
         SELECT 'task_'||md5(e.session_id||':abandoned_cart'),e.customer_id,e.session_id,'abandoned_cart',
           'Связаться по брошенной корзине','Клиент сохранил корзину и давно не возвращался. Уточнить актуальность заказа.',
           now(),'abandoned_cart:'||e.session_id
         FROM eligible e ON CONFLICT(dedupe_key) DO NOTHING RETURNING cart_session_id
       )
       UPDATE shop_carts c SET recovery_state='task_created',recovery_task_created_at=now(),updated_at=now()
       FROM eligible e WHERE c.session_id=e.session_id
       RETURNING c.session_id`,[abandonedHours]
    );
    const repeat=await client.query(
      `INSERT INTO shop_manager_tasks(id,customer_id,order_id,task_type,title,description,due_at,dedupe_key)
       SELECT 'task_'||md5(o.id||':repeat_purchase'),o.customer_id,o.id,'repeat_purchase',
         'Предложить повторную покупку','После завершённого заказа прошло 30 дней. Проверить потребность в повторной покупке.',
         now(),'repeat_purchase:'||o.id
       FROM shop_orders o JOIN shop_customers c ON c.id=o.customer_id
       WHERE o.status='completed' AND o.created_at<now()-interval '30 days'
         AND NOT EXISTS(SELECT 1 FROM shop_orders newer WHERE newer.customer_id=o.customer_id AND newer.created_at>o.created_at)
       ON CONFLICT(dedupe_key) DO NOTHING RETURNING id`
    );
    await client.query('COMMIT');
    return res.json({success:true,abandonedCartTasks:abandoned.rowCount,repeatPurchaseTasks:repeat.rowCount});
  } catch(error) {
    await client.query('ROLLBACK');
    console.error('[p3.shop_automation.cron]',error);
    return res.status(503).json({success:false,message:'Automation run failed'});
  } finally { client.release(); }
});

p3Router.get('/api/admin/shop/notifications', requireAdminKey, async (_req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Notification queue unavailable'});
  const [counts, recent] = await Promise.all([
    pool.query("SELECT status,count(*)::int AS total FROM shop_notification_outbox GROUP BY status"),
    pool.query("SELECT id,event_type,aggregate_id,status,attempts,next_attempt_at,last_error,created_at,sent_at FROM shop_notification_outbox ORDER BY created_at DESC LIMIT 50")
  ]);
  res.json({success:true,counts:counts.rows,items:recent.rows});
});

p3Router.post('/api/admin/shop/notifications/retry', requireAdminKey, async (_req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Notification queue unavailable'});
  const due = await pool.query("SELECT id FROM shop_notification_outbox WHERE (status IN ('pending','failed') OR (status='processing' AND updated_at<now()-interval '10 minutes')) AND next_attempt_at<=now() ORDER BY created_at LIMIT 25");
  const results = [];
  for (const row of due.rows) results.push({id:row.id,sent:await deliverNotification(row.id)});
  res.json({success:true,processed:results.length,results});
});

export const notifyOrderStatusChange = async (order) => {
  if (!pool || !order?.id) return { sent:false, reason:'missing_order' };
  const statusLabels = { new:'Новый', confirmed:'Подтверждён', processing:'В обработке', shipped:'Отправлен', completed:'Завершён', cancelled:'Отменён', refunded:'Возврат' };
  const text = [
    '🔔 Изменён статус заказа REZO MARKET',
    `Заказ: ${order.id}`,
    `Клиент: ${order.customer_name || 'Клиент'}`,
    `Статус: ${statusLabels[order.status] || order.status}`,
  ].join('\n');
  const eventVersion = order.updated_at ? new Date(order.updated_at).getTime() : Date.now();
  const eventType = `order.status.${String(order.status).replace(/[^a-z0-9_-]/gi,'')}.${eventVersion}`;
  await pool.query(
    "INSERT INTO shop_notification_outbox(id,event_type,aggregate_id,channel,payload) VALUES($1,$2,$3,'telegram',$4::jsonb) ON CONFLICT(event_type,aggregate_id,channel) DO NOTHING",
    [id('notify'),eventType,order.id,JSON.stringify({text})]
  );
  const found = await pool.query('SELECT id FROM shop_notification_outbox WHERE event_type=$1 AND aggregate_id=$2 AND channel=$3 LIMIT 1',[eventType,order.id,'telegram']);
  return { sent:found.rows[0] ? await deliverNotification(found.rows[0].id) : false };
};
