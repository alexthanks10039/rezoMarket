import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { authenticateAdminCredentials, createAdminSessionToken, requireAdminKey, getAdminPermissions } from '../modules/shared/admin-auth.js';
import { pool } from './db.js';
import { notifyOrderStatusChange } from '../p3.routes.js';

export const adminP2Router = Router();

const loginAttempts = new Map();
adminP2Router.post('/api/admin/auth/login', (req,res) => {
  const ip=String(req.ip||req.socket?.remoteAddress||'unknown'); const now=Date.now(); const previous=loginAttempts.get(ip);
  if(previous?.blockedUntil>now) return res.status(429).json({success:false,message:'Слишком много попыток. Повторите через минуту.'});
  const role=authenticateAdminCredentials(req.body?.username,req.body?.password);
  if(!role){const attempt=previous?.startedAt>now-60000?previous:{count:0,startedAt:now}; attempt.count+=1; if(attempt.count>=5) attempt.blockedUntil=now+60000; loginAttempts.set(ip,attempt); return res.status(401).json({success:false,message:'Неверный логин или пароль'});}
  loginAttempts.delete(ip);
  try{return res.json({success:true,token:createAdminSessionToken(role),permissions:getAdminPermissions(role),expiresIn:28800});}
  catch(error){console.error('[admin.auth.login]',error);return res.status(503).json({success:false,message:'Авторизация не настроена на сервере'});}
});

adminP2Router.use('/api/admin/shop', requireAdminKey);

const fail = (res, error, fallback) => {
  console.error('[shop.admin.p2]', error);
  return res.status(503).json({ success: false, message: fallback });
};
const clean = (value, max = 10000) => String(value ?? '').trim().slice(0, max);
const validSlug = (value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const ORDER_STATUSES = new Set(['new','confirmed','processing','shipped','completed','cancelled','refunded']);

adminP2Router.get('/api/admin/shop/session', (req, res) => res.json({ success:true, permissions:getAdminPermissions(req.adminRole) }));

const imageSignatures = {
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.length > 8 && b.subarray(0,8).toString('hex') === '89504e470d0a1a0a',
  'image/webp': (b) => b.length > 12 && b.subarray(0,4).toString() === 'RIFF' && b.subarray(8,12).toString() === 'WEBP',
  'image/gif': (b) => b.length > 6 && ['GIF87a','GIF89a'].includes(b.subarray(0,6).toString()),
};

adminP2Router.post('/api/admin/shop/media', async (req, res) => {
  if (!pool) return res.status(503).json({success:false,message:'Database unavailable'});
  const mime=clean(req.body?.mimeType,40), filename=clean(req.body?.filename,180).replace(/[^a-zA-Z0-9._ -]/g,'_');
  const encoded=String(req.body?.dataBase64||'').replace(/^data:[^;]+;base64,/,'');
  if (!Object.hasOwn(imageSignatures,mime) || !encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    return res.status(400).json({success:false,message:'Поддерживаются JPEG, PNG, WebP и GIF'});
  }
  const data=Buffer.from(encoded,'base64');
  if (!data.length || data.length>3*1024*1024 || !imageSignatures[mime](data)) {
    return res.status(400).json({success:false,message:'Файл повреждён или превышает лимит 3 МБ'});
  }
  try {
    const id=randomUUID();
    await pool.query(
      'INSERT INTO shop_media_assets(id,filename,mime_type,size_bytes,content,created_by) VALUES($1,$2,$3,$4,$5,$6)',
      [id,filename||'image',mime,data.length,data,req.adminRole||'admin']
    );
    return res.status(201).json({success:true,asset:{id,filename,mimeType:mime,sizeBytes:data.length,url:'/api/shop/media/'+id}});
  } catch(error){return fail(res,error,'Media upload failed');}
});

adminP2Router.get('/api/shop/media/:id', async (req, res) => {
  if (!pool) return res.status(503).end();
  try {
    const result=await pool.query('SELECT mime_type,content FROM shop_media_assets WHERE id=$1 AND is_deleted=false LIMIT 1',[req.params.id]);
    if (!result.rowCount) return res.status(404).end();
    res.set('Content-Type',result.rows[0].mime_type);
    res.set('Content-Length',String(result.rows[0].content.length));
    res.set('Cache-Control','public, max-age=31536000, immutable');
    res.set('X-Content-Type-Options','nosniff');
    return res.send(result.rows[0].content);
  } catch(error){console.error('[shop.media.read]',error);return res.status(503).end();}
});

adminP2Router.get('/api/shop/pages/:slug', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const result=await pool.query("SELECT title,slug,content,seo_title,seo_description,published_at FROM shop_content_pages WHERE slug=$1 AND is_active=true AND publication_status='published' LIMIT 1",[req.params.slug]);
    if (!result.rowCount) return res.status(404).json({ success:false,message:'Page not found' });
    return res.json({ success:true,page:result.rows[0] });
  } catch (error) { return fail(res,error,'Content page unavailable'); }
});

adminP2Router.get('/api/shop/settings', async (_req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const result=await pool.query("SELECT company_name,phone,whatsapp,telegram,email,address,working_hours,manager_name FROM shop_store_settings WHERE id='default' LIMIT 1");
    return res.json({ success:true,settings:result.rows[0] || null });
  } catch (error) { return fail(res,error,'Public store settings unavailable'); }
});

adminP2Router.get('/api/admin/shop/orders', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false, message:'Database unavailable' });
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const status = clean(req.query.status, 32) || null;
    const result = await pool.query(
      `SELECT o.*, COALESCE(json_agg(json_build_object(
        'id',i.id,'productId',i.product_id,'title',i.title,'sku',i.sku,
        'price',i.unit_price,'quantity',i.quantity,'metadata',i.metadata
      )) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items
       FROM shop_orders o LEFT JOIN shop_order_items i ON i.order_id=o.id
       WHERE ($1::text IS NULL OR o.status=$1)
       GROUP BY o.id ORDER BY o.created_at DESC LIMIT $2`,
      [status, limit]
    );
    return res.json({ success:true, items:result.rows, provider:'neon' });
  } catch (error) { return fail(res,error,'Orders unavailable'); }
});

adminP2Router.patch('/api/admin/shop/orders/:id/status', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false, message:'Database unavailable' });
  const status = clean(req.body?.status, 32);
  if (!ORDER_STATUSES.has(status)) return res.status(400).json({ success:false,message:'Invalid order status' });
  try {
    const result = await pool.query(
      'UPDATE shop_orders SET status=$1,metadata=metadata || $2::jsonb,updated_at=now() WHERE id=$3 AND status IS DISTINCT FROM $1 RETURNING *',
      [status, JSON.stringify({ adminNote:clean(req.body?.note,2000) || null }), req.params.id]
    );
    if (!result.rowCount) {
      const existing = await pool.query('SELECT * FROM shop_orders WHERE id=$1',[req.params.id]);
      if (!existing.rowCount) return res.status(404).json({ success:false,message:'Order not found' });
      return res.json({ success:true, order:existing.rows[0], unchanged:true, notification:{sent:false,reason:'status_unchanged'} });
    }
    const notification = await notifyOrderStatusChange(result.rows[0]).catch(error => {
      console.error('[shop.order.status_notification]', error);
      return { sent:false, error:'Notification failed' };
    });
    return res.json({ success:true, order:result.rows[0], notification });
  } catch (error) { return fail(res,error,'Order status update failed'); }
});

adminP2Router.get('/api/admin/shop/settings', async (_req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const result = await pool.query("SELECT * FROM shop_store_settings WHERE id='default' LIMIT 1");
    return res.json({ success:true, settings:result.rows[0] || { id:'default',demo_mode:true } });
  } catch (error) { return fail(res,error,'Store settings unavailable'); }
});

adminP2Router.put('/api/admin/shop/settings', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  const b = req.body || {};
  try {
    const result = await pool.query(
      `INSERT INTO shop_store_settings(id,company_name,phone,whatsapp,telegram,email,address,working_hours,manager_name,demo_mode,updated_at)
       VALUES('default',$1,$2,$3,$4,$5,$6,$7,$8,$9,now())
       ON CONFLICT(id) DO UPDATE SET company_name=EXCLUDED.company_name,phone=EXCLUDED.phone,
       whatsapp=EXCLUDED.whatsapp,telegram=EXCLUDED.telegram,email=EXCLUDED.email,address=EXCLUDED.address,
       working_hours=EXCLUDED.working_hours,manager_name=EXCLUDED.manager_name,demo_mode=EXCLUDED.demo_mode,updated_at=now()
       RETURNING *`,
      [clean(b.company_name,200),clean(b.phone,80),clean(b.whatsapp,120),clean(b.telegram,120),
       clean(b.email,200),clean(b.address,500),clean(b.working_hours,300),clean(b.manager_name,160),b.demo_mode !== false]
    );
    return res.json({ success:true, settings:result.rows[0] });
  } catch (error) { return fail(res,error,'Store settings update failed'); }
});

adminP2Router.get('/api/admin/shop/pages', async (_req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const result = await pool.query('SELECT * FROM shop_content_pages ORDER BY updated_at DESC');
    return res.json({ success:true, items:result.rows });
  } catch (error) { return fail(res,error,'Content pages unavailable'); }
});

const pageSnapshot = (page) => ({
  title:page.title, slug:page.slug, content:page.content,
  seo_title:page.seo_title, seo_description:page.seo_description,
  publication_status:page.publication_status, is_active:page.is_active,
  published_at:page.published_at
});

const savePageRevision = async (client, page, actor, note = null) => {
  await client.query(
    `INSERT INTO shop_content_page_versions(page_id,version,snapshot,created_by,note)
     VALUES($1,$2,$3::jsonb,$4,$5)
     ON CONFLICT(page_id,version) DO NOTHING`,
    [page.id,page.version,JSON.stringify(pageSnapshot(page)),actor,note]
  );
};

adminP2Router.get('/api/admin/shop/pages/:id/versions', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Database unavailable'});
  try {
    const result=await pool.query(
      `SELECT id,page_id,version,created_by,note,created_at
       FROM shop_content_page_versions WHERE page_id=$1 ORDER BY version DESC LIMIT 100`,
      [req.params.id]
    );
    return res.json({success:true,items:result.rows});
  } catch(error){return fail(res,error,'Page versions unavailable');}
});

adminP2Router.post('/api/admin/shop/pages', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  const b=req.body||{}, title=clean(b.title,200), slug=clean(b.slug,180).toLowerCase();
  if (!title || !validSlug(slug)) return res.status(400).json({ success:false,message:'Title and valid slug are required' });
  const status=['draft','published','archived'].includes(b.publication_status)?b.publication_status:'draft';
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const result=await client.query(
      `INSERT INTO shop_content_pages(id,title,slug,content,seo_title,seo_description,publication_status,is_active,published_at,version)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7='published' THEN now() ELSE NULL END,1) RETURNING *`,
      [randomUUID(),title,slug,clean(b.content,50000),clean(b.seo_title,200),clean(b.seo_description,500),status,b.is_active!==false]
    );
    await savePageRevision(client,result.rows[0],req.adminRole||'admin','Создание страницы');
    await client.query('COMMIT');
    return res.status(201).json({ success:true,page:result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[shop.page.create]', error);
    return res.status(error.code==='23505'?409:503).json({ success:false,message:error.code==='23505'?'This slug is already in use':'Page creation failed' });
  } finally { client.release(); }
});

adminP2Router.patch('/api/admin/shop/pages/:id', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  const b=req.body||{}, title=clean(b.title,200), slug=clean(b.slug,180).toLowerCase();
  const expectedVersion=Number(b.expected_version);
  if (!title || !validSlug(slug)) return res.status(400).json({ success:false,message:'Title and valid slug are required' });
  if (!Number.isInteger(expectedVersion)||expectedVersion<1) return res.status(400).json({success:false,message:'expected_version is required'});
  const status=['draft','published','archived'].includes(b.publication_status)?b.publication_status:'draft';
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const current=await client.query('SELECT * FROM shop_content_pages WHERE id=$1 FOR UPDATE',[req.params.id]);
    if(!current.rowCount){await client.query('ROLLBACK');return res.status(404).json({success:false,message:'Page not found'});}
    if(Number(current.rows[0].version)!==expectedVersion){
      await client.query('ROLLBACK');
      return res.status(409).json({success:false,code:'VERSION_CONFLICT',message:'Страница уже изменена другим пользователем. Обновите данные перед сохранением.',current_version:Number(current.rows[0].version)});
    }
    const result=await client.query(
      `UPDATE shop_content_pages SET title=$1,slug=$2,content=$3,seo_title=$4,seo_description=$5,
       publication_status=$6,is_active=$7,published_at=CASE WHEN $6='published' THEN COALESCE(published_at,now()) ELSE NULL END,
       version=version+1,updated_at=now() WHERE id=$8 AND version=$9 RETURNING *`,
      [title,slug,clean(b.content,50000),clean(b.seo_title,200),clean(b.seo_description,500),status,b.is_active!==false,req.params.id,expectedVersion]
    );
    if(!result.rowCount){await client.query('ROLLBACK');return res.status(409).json({success:false,code:'VERSION_CONFLICT',message:'Страница изменилась. Обновите данные.'});}
    await savePageRevision(client,result.rows[0],req.adminRole||'admin',clean(b.revision_note,500));
    await client.query('COMMIT');
    return res.json({success:true,page:result.rows[0]});
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[shop.page.update]', error);
    return res.status(error.code==='23505'?409:503).json({success:false,message:error.code==='23505'?'This slug is already in use':'Page update failed'});
  } finally { client.release(); }
});

adminP2Router.post('/api/admin/shop/pages/:id/restore/:version', async (req,res) => {
  if (!pool) return res.status(503).json({success:false,message:'Database unavailable'});
  const version=Number(req.params.version), expectedVersion=Number(req.body?.expected_version);
  if(!Number.isInteger(version)||version<1||!Number.isInteger(expectedVersion)||expectedVersion<1)
    return res.status(400).json({success:false,message:'Valid version and expected_version are required'});
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const current=await client.query('SELECT * FROM shop_content_pages WHERE id=$1 FOR UPDATE',[req.params.id]);
    if(!current.rowCount){await client.query('ROLLBACK');return res.status(404).json({success:false,message:'Page not found'});}
    if(Number(current.rows[0].version)!==expectedVersion){await client.query('ROLLBACK');return res.status(409).json({success:false,code:'VERSION_CONFLICT',message:'Страница изменилась. Обновите данные перед восстановлением.',current_version:Number(current.rows[0].version)});}
    const revision=await client.query('SELECT snapshot FROM shop_content_page_versions WHERE page_id=$1 AND version=$2',[req.params.id,version]);
    if(!revision.rowCount){await client.query('ROLLBACK');return res.status(404).json({success:false,message:'Version not found'});}
    const s=revision.rows[0].snapshot;
    const result=await client.query(
      `UPDATE shop_content_pages SET title=$1,slug=$2,content=$3,seo_title=$4,seo_description=$5,
       publication_status=$6,is_active=$7,published_at=$8,version=version+1,updated_at=now()
       WHERE id=$9 AND version=$10 RETURNING *`,
      [s.title,s.slug,s.content,s.seo_title,s.seo_description,s.publication_status,s.is_active,s.published_at,req.params.id,expectedVersion]
    );
    await savePageRevision(client,result.rows[0],req.adminRole||'admin',`Восстановление версии ${version}`);
    await client.query('COMMIT');
    return res.json({success:true,page:result.rows[0],restored_version:version});
  } catch(error){await client.query('ROLLBACK');console.error('[shop.page.restore]', error);return res.status(error.code==='23505'?409:503).json({success:false,message:error.code==='23505'?'Cannot restore: slug is already in use':'Page restore failed'});}
  finally{client.release();}
});

adminP2Router.delete('/api/admin/shop/pages/:id', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const result=await pool.query("UPDATE shop_content_pages SET publication_status='archived',is_active=false,version=version+1,updated_at=now() WHERE id=$1 RETURNING *", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ success:false,message:'Page not found' });
    const client=await pool.connect();
    try { await savePageRevision(client,result.rows[0],req.adminRole||'admin','Архивация страницы'); }
    finally { client.release(); }
    return res.json({ success:true,archived:true,page:result.rows[0] });
  } catch (error) { return fail(res,error,'Page archive failed'); }
});

adminP2Router.put('/api/admin/shop/channels/:code', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  const code=clean(req.params.code,40).toLowerCase(), title=clean(req.body?.title,120);
  if (!/^[a-z0-9_-]+$/.test(code) || !title) return res.status(400).json({ success:false,message:'Valid channel code and title are required' });
  try {
    const result=await pool.query(
      'UPDATE sales_channels SET title=$1,is_active=$2,settings=$3::jsonb,updated_at=now() WHERE code=$4 RETURNING code,title,is_active,settings',
      [title,req.body?.is_active!==false,JSON.stringify(req.body?.settings && typeof req.body.settings==='object' ? req.body.settings : {}),code]
    );
    if (!result.rowCount) return res.status(404).json({ success:false,message:'Sales channel not found' });
    return res.json({ success:true,channel:result.rows[0] });
  } catch (error) { return fail(res,error,'Sales channel update failed'); }
});

adminP2Router.get('/api/admin/shop/selection-requests', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const result=await pool.query('SELECT * FROM product_selection_requests ORDER BY created_at DESC LIMIT $1',[Math.min(200,Math.max(1,Number(req.query.limit)||100))]);
    return res.json({ success:true,items:result.rows });
  } catch (error) { return fail(res,error,'Selection requests unavailable'); }
});

adminP2Router.patch('/api/admin/shop/selection-requests/:id', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  const status=clean(req.body?.status,32);
  if (!['new','in_progress','completed','cancelled'].includes(status)) return res.status(400).json({ success:false,message:'Invalid request status' });
  try {
    const result=await pool.query('UPDATE product_selection_requests SET status=$1,updated_at=now() WHERE id=$2 RETURNING *',[status,req.params.id]);
    if (!result.rowCount) return res.status(404).json({ success:false,message:'Selection request not found' });
    return res.json({ success:true,request:result.rows[0] });
  } catch (error) { return fail(res,error,'Selection request update failed'); }
});

adminP2Router.get('/api/admin/shop/history', async (req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const limit=Math.min(200,Math.max(1,Number(req.query.limit)||100));
    const entityType=clean(req.query.entity_type,80)||null;
    const result=await pool.query(
      `SELECT id,entity_type,entity_id,action,actor,before_data,after_data,created_at
       FROM shop_admin_change_log
       WHERE ($1::text IS NULL OR entity_type=$1)
       ORDER BY created_at DESC,id DESC LIMIT $2`,
      [entityType,limit]
    );
    return res.json({success:true,items:result.rows});
  } catch(error){return fail(res,error,'Change history unavailable');}
});

adminP2Router.get('/api/admin/shop/analytics', async (_req, res) => {
  if (!pool) return res.status(503).json({ success:false,message:'Database unavailable' });
  try {
    const [totals, events, topProducts] = await Promise.all([
      pool.query(`SELECT count(*)::int AS events,
        count(*) FILTER (WHERE event_type='product_view')::int AS product_views,
        count(*) FILTER (WHERE event_type='add_to_cart')::int AS add_to_cart,
        count(*) FILTER (WHERE event_type='selection_form_submitted')::int AS selection_requests,
        count(DISTINCT session_id)::int AS sessions
        FROM shop_analytics_events WHERE created_at >= now()-interval '30 days'`),
      pool.query(`SELECT event_type,count(*)::int AS total FROM shop_analytics_events
        WHERE created_at >= now()-interval '30 days' GROUP BY event_type ORDER BY total DESC LIMIT 12`),
      pool.query(`SELECT product_id,count(*)::int AS views FROM shop_analytics_events
        WHERE event_type='product_view' AND product_id IS NOT NULL AND created_at >= now()-interval '30 days'
        GROUP BY product_id ORDER BY views DESC LIMIT 10`)
    ]);
    return res.json({ success:true, totals:totals.rows[0], events:events.rows, topProducts:topProducts.rows });
  } catch (error) { return fail(res,error,'Analytics unavailable'); }
});
