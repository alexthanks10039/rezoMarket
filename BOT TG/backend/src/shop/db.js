import pg from 'pg';

const { Pool } = pg;
const poolMax = Math.min(50, Math.max(1, Number.parseInt(process.env.DB_POOL_MAX || '10', 10) || 10));

export const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: poolMax,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  keepAlive: true,
  ssl: process.env.DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
}) : null;

pool?.on('error', (error) => {
  console.error('[database.pool.error]', error.message);
});

export const isDatabaseConfigured = () => Boolean(pool);

const REQUIRED_TABLES = [
  'shop_categories',
  'shop_products',
  'sales_channels',
  'product_channel_listings',
  'shop_orders',
  'shop_order_items',
  'product_selection_requests',
  'shop_analytics_events',
  'shop_carts',
  'shop_cart_items',
  'shop_store_settings',
  'shop_admin_users',
  'catalog_import_batches',
  'catalog_import_rows',
  'catalog_category_mappings',
  'product_source_observations',
  'shop_admin_change_log',
  'shop_content_pages',
  'shop_media_assets',
  'shop_customers',
  'shop_customer_notes',
  'shop_customer_access_tokens',
  'shop_notification_outbox',
  'shop_customer_otp_challenges',
  'shop_customer_addresses',
  'shop_customer_favorites',
  'shop_manager_tasks',
  'app_schema_migrations',
];

const REQUIRED_COLUMNS = [
  ['shop_products', 'is_demo'],
  ['shop_products', 'publication_status'],
  ['shop_products', 'no_image_approved'],
  ['shop_products', 'source'],
  ['product_channel_listings', 'price_observed_at'],
  ['product_channel_listings', 'availability_observed_at'],
  ['product_channel_listings', 'last_source_snapshot'],
  ['shop_carts', 'recovery_consent_at'],
];

export const getDatabaseHealth = async () => {
  if (!pool) {
    return { ok: false, status: 'not_configured', message: 'DATABASE_URL is not set' };
  }

  try {
    const [databaseResult, tableResult, columnResult] = await Promise.all([
      pool.query(`
        SELECT current_database() AS database,
          EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector') AS vector_extension
      `),
      pool.query(
        `SELECT expected.table_name,
          to_regclass('public.' || quote_ident(expected.table_name)) IS NOT NULL AS exists
         FROM unnest($1::text[]) AS expected(table_name)`,
        [REQUIRED_TABLES],
      ),
      pool.query(
        `SELECT expected.table_name, expected.column_name,
          EXISTS (
            SELECT 1 FROM information_schema.columns c
            WHERE c.table_schema = 'public'
              AND c.table_name = expected.table_name
              AND c.column_name = expected.column_name
          ) AS exists
         FROM unnest($1::text[], $2::text[]) AS expected(table_name, column_name)`,
        [REQUIRED_COLUMNS.map(([table]) => table), REQUIRED_COLUMNS.map(([, column]) => column)],
      ),
    ]);

    const missingTables = tableResult.rows.filter((row) => !row.exists).map((row) => row.table_name);
    const missingColumns = columnResult.rows
      .filter((row) => !row.exists)
      .map((row) => `${row.table_name}.${row.column_name}`);
    const migrationsApplied = tableResult.rows.some((row) => row.table_name === 'app_schema_migrations' && row.exists)
      ? Number((await pool.query('SELECT COUNT(*)::int AS count FROM public.app_schema_migrations')).rows[0].count)
      : 0;
    const vectorExtension = databaseResult.rows[0].vector_extension === true;
    const ok = missingTables.length === 0 && missingColumns.length === 0 && vectorExtension;

    return {
      ok,
      status: ok ? 'ready' : 'schema_incomplete',
      database: databaseResult.rows[0].database,
      migrationsApplied,
      tablesChecked: REQUIRED_TABLES.length,
      missingTables,
      missingColumns,
      vectorExtension,
    };
  } catch (error) {
    return { ok: false, status: 'error', message: error.message };
  }
};

const mapProduct = (r) => ({
  id: r.id, categoryId: r.category_id, title: r.title, slug: r.slug, sku: r.sku,
  description: r.description, brand: r.brand, price: r.price == null ? null : Number(r.price),
  currency: r.currency || 'KZT', inStock: r.stock_quantity == null ? null : Number(r.stock_quantity) > 0,
  stockQty: r.stock_quantity == null ? null : Number(r.stock_quantity), size: r.size, material: r.material,
  applianceType: r.appliance_type, specs: r.specs || {}, compatibility: r.compatibility || [],
  analogs: r.analogs || [], tags: r.tags || [], images: r.images || [],
  isActive: r.is_active, isDemo: r.is_demo === true, productType: r.product_type,
  purchaseChannel: r.purchase_channel || null, purchaseUrl: r.external_url || null,
  marketplaces: r.external_url ? [{ name: r.purchase_channel === 'kaspi' ? 'Kaspi' : 'Магазин', url: r.external_url }] : [],
  priceObservedAt: r.price_observed_at || null, availabilityObservedAt: r.availability_observed_at || null,
  publicationStatus: r.publication_status || 'published', noImageApproved: r.no_image_approved === true,
  innerD: r.inner_d == null ? null : Number(r.inner_d),
  outerD: r.outer_d == null ? null : Number(r.outer_d),
  height: r.height == null ? null : Number(r.height), unit: r.unit || 'шт',
  category: r.category_id ? { id: r.category_id, title: r.category_title, slug: r.category_slug } : null,
  createdAt: r.created_at, updatedAt: r.updated_at,
});

const selectProducts = `SELECT p.*, c.title AS category_title, c.slug AS category_slug, l.price, l.currency, l.stock_quantity, l.external_url, l.channel_id AS purchase_channel, l.price_observed_at, l.availability_observed_at FROM shop_products p LEFT JOIN shop_categories c ON c.id=p.category_id LEFT JOIN LATERAL (SELECT pcl.* FROM product_channel_listings pcl WHERE pcl.product_id=p.id AND pcl.channel_id IN ('website','kaspi') ORDER BY CASE WHEN pcl.channel_id='website' AND (pcl.price IS NOT NULL OR pcl.external_url IS NOT NULL) THEN 0 WHEN pcl.channel_id='kaspi' THEN 1 ELSE 2 END LIMIT 1) l ON true WHERE p.is_active=true AND COALESCE(p.publication_status,'published')='published'`;

export const listCategories = async () => {
  if (!pool) return null;
  const r = await pool.query("SELECT c.*, COUNT(p.id)::int AS products_count FROM shop_categories c LEFT JOIN shop_products p ON p.category_id=c.id AND p.is_active=true AND COALESCE(p.publication_status,'published')='published' WHERE c.is_active=true GROUP BY c.id ORDER BY c.sort_order,c.title");
  return r.rows.map(x => ({ ...x, productsCount: x.products_count }));
};

export const getCategoryBySlug = async (slug) => {
  if (!pool) return null;
  const r = await pool.query('SELECT * FROM shop_categories WHERE slug=$1 AND is_active=true LIMIT 1', [slug]);
  return r.rows[0] || null;
};

export const getCatalogFilters = async () => {
  if (!pool) return null;
  const r = await pool.query("SELECT p.brand,p.material,p.appliance_type,p.compatibility,l.price FROM shop_products p LEFT JOIN LATERAL (SELECT pcl.price FROM product_channel_listings pcl WHERE pcl.product_id=p.id AND pcl.channel_id IN ('website','kaspi') ORDER BY CASE WHEN pcl.channel_id='website' THEN 0 ELSE 1 END LIMIT 1) l ON true WHERE p.is_active=true AND COALESCE(p.publication_status,'published')='published'");
  if (!r.rows.length) return { brands: [], materials: [], applianceTypes: [], compatibility: [], minPrice: 0, maxPrice: 0 };
  const unique = a => [...new Set(a.flat().filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b,'ru'));
  const prices = r.rows.filter(x=>x.price != null).map(x=>Number(x.price)).filter(Number.isFinite);
  return { brands:unique(r.rows.map(x=>x.brand)), materials:unique(r.rows.map(x=>x.material)), applianceTypes:unique(r.rows.map(x=>x.appliance_type)), compatibility:unique(r.rows.map(x=>x.compatibility||[])), minPrice:prices.length?Math.min(...prices):0, maxPrice:prices.length?Math.max(...prices):0 };
};

export const searchCatalog = async (filters = {}) => {
  if (!pool) return null;
  const r = await pool.query(selectProducts + ' ORDER BY p.title');
  let items = r.rows.map(mapProduct);
  const has = (v,t) => String(v ?? '').toLowerCase().includes(String(t).toLowerCase());
  if (filters.slug) items = items.filter(x=>x.slug===filters.slug);
  if (filters.category) items = items.filter(x=>x.category?.slug===filters.category);
  const term = filters.q || filters.search;
  if (term) items = items.filter(x=>[x.title,x.sku,x.brand,x.size,x.applianceType,x.material,x.description,...x.tags,...x.compatibility].some(v=>has(v,term)));
  for (const [k,f] of [['brand','brand'],['size','size'],['applianceType','applianceType'],['material','material']]) if(filters[k]) items=items.filter(x=>has(x[f],filters[k]));
  if(filters.compatibility) items=items.filter(x=>x.compatibility.some(v=>has(v,filters.compatibility)));
  if(filters.minPrice!=null) items=items.filter(x=>Number(x.price)>=Number(filters.minPrice));
  if(filters.maxPrice!=null) items=items.filter(x=>Number(x.price)<=Number(filters.maxPrice));
  if(String(filters.inStock).toLowerCase()==='true') items=items.filter(x=>x.inStock);
  if(String(filters.inStock).toLowerCase()==='false') items=items.filter(x=>x.inStock===false);
  if(filters.sort==='price_asc') items.sort((a,b)=>(a.price??0)-(b.price??0));
  if(filters.sort==='price_desc') items.sort((a,b)=>(b.price??0)-(a.price??0));
  if(filters.sort==='in_stock') items.sort((a,b)=>Number(b.inStock)-Number(a.inStock));
  if(filters.sort==='stock_desc') items.sort((a,b)=>b.stockQty-a.stockQty);
  const total=items.length, page=Math.max(1,Number(filters.page)||1), limit=Math.min(100,Math.max(1,Number(filters.limit)||12));
  return { items:items.slice((page-1)*limit,page*limit), total, page, limit, provider:'neon' };
};

export const getProductBySlug = async (slug) => {
  if (!pool) return null;
  const r = await pool.query(selectProducts + ' AND p.slug=$1 LIMIT 1', [slug]);
  return r.rows[0] ? mapProduct(r.rows[0]) : null;
};

const loadCart = async (sessionId) => {
  const cartResult = await pool.query('SELECT * FROM shop_carts WHERE session_id=$1', [sessionId]);
  if (!cartResult.rows[0]) return null;
  const itemsResult = await pool.query("SELECT ci.id,ci.product_id,ci.quantity,p.title,p.slug,p.sku,l.price,l.currency FROM shop_cart_items ci JOIN shop_products p ON p.id=ci.product_id LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website' WHERE ci.session_id=$1 AND p.is_active=true AND COALESCE(p.publication_status,'published')='published' ORDER BY ci.created_at", [sessionId]);
  const items = itemsResult.rows.map(x => ({ id:x.id, productId:x.product_id, title:x.title, slug:x.slug, sku:x.sku, price:Number(x.price||0), quantity:Number(x.quantity), currency:x.currency||'KZT' }));
  return { id:cartResult.rows[0].id, sessionId, items, itemCount:items.reduce((s,x)=>s+x.quantity,0), totalAmount:items.reduce((s,x)=>s+x.price*x.quantity,0) };
};

export const getOrCreateCart = async (sessionId) => {
  if (!pool) return null;
  const id = 'cart_' + Date.now() + '_' + Math.random().toString(36).slice(2,8);
  await pool.query('INSERT INTO shop_carts(session_id,id) VALUES($1,$2) ON CONFLICT(session_id) DO NOTHING', [sessionId,id]);
  return loadCart(sessionId);
};

export const addCartItem = async (sessionId, productId, quantity=1) => {
  if (!pool) return null;
  const found = await pool.query("SELECT id FROM shop_products WHERE (id=$1 OR slug=$1 OR sku=$1) AND is_active=true AND COALESCE(publication_status,'published')='published' LIMIT 1", [productId]);
  if (!found.rows[0]) return null;
  const id = 'ci_' + Date.now() + '_' + Math.random().toString(36).slice(2,8);
  await pool.query('INSERT INTO shop_cart_items(id,session_id,product_id,quantity) VALUES($1,$2,$3,$4) ON CONFLICT(session_id,product_id) DO UPDATE SET quantity=shop_cart_items.quantity+EXCLUDED.quantity,updated_at=now()', [id,sessionId,found.rows[0].id,Math.max(1,Math.floor(Number(quantity)||1))]);
  return getOrCreateCart(sessionId);
};

export const updateCartItem = async (sessionId,itemId,quantity) => {
  if (!pool) return null;
  if (Number(quantity)<=0) await pool.query('DELETE FROM shop_cart_items WHERE session_id=$1 AND id=$2',[sessionId,itemId]);
  else await pool.query('UPDATE shop_cart_items SET quantity=$3,updated_at=now() WHERE session_id=$1 AND id=$2',[sessionId,itemId,Math.floor(Number(quantity))]);
  return loadCart(sessionId);
};

export const removeCartItem = async (sessionId,itemId) => {
  if (!pool) return null;
  await pool.query('DELETE FROM shop_cart_items WHERE session_id=$1 AND id=$2',[sessionId,itemId]);
  return loadCart(sessionId);
};

export const clearCart = async (sessionId) => {
  if (!pool) return null;
  await pool.query('DELETE FROM shop_cart_items WHERE session_id=$1',[sessionId]);
  return loadCart(sessionId);
};

export const saveOrder = async (order) => {
  if (!pool) return null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("INSERT INTO shop_orders(id,customer_name,phone,email,city,address,contact_method,delivery_method,delivery,comment,status,currency,total_amount,source,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,'new','KZT',$10,$11,$12::jsonb) ON CONFLICT(id) DO NOTHING", [order.id,order.customerName,order.phone,order.email||null,order.city||null,order.address||null,order.contactMethod||null,order.deliveryMethod||null,order.comment||null,Number(order.totalAmount||0),order.source||'website',JSON.stringify({sessionId:order.sessionId||null})]);
    for (const item of order.items||[]) { const productResult = await client.query('SELECT id FROM shop_products WHERE id=$1 OR slug=$1 OR sku=$2 LIMIT 1', [item.productId||item.slug||null,item.sku||null]); const productId = productResult.rows[0]?.id || null; await client.query('INSERT INTO shop_order_items(order_id,product_id,title,sku,unit_price,quantity,metadata) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)', [order.id,productId,item.title,item.sku||null,Number(item.price||0),Number(item.quantity||1),JSON.stringify({slug:item.slug||item.productId||null})]); }
    await client.query('COMMIT');
    return order;
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

const mapAdminOrder = (row, items = []) => {
  const metadata = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
    ? row.metadata
    : {};
  return {
    id: row.id,
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email,
    city: row.city,
    address: row.address,
    contactMethod: row.contact_method,
    deliveryMethod: row.delivery_method,
    comment: row.comment,
    status: row.status,
    currency: row.currency,
    totalAmount: Number(row.total_amount),
    source: row.source,
    vendureOrderId: metadata.vendureOrderId || null,
    vendureOrderCode: metadata.vendureOrderCode || null,
    vendureOrderState: metadata.vendureOrderState || null,
    vendureCurrencyCode: metadata.vendureCurrencyCode || null,
    vendureTotalWithTax: metadata.vendureTotalWithTax == null ? null : Number(metadata.vendureTotalWithTax),
    meta: metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  };
};

export const getAdminOrderById = async (orderId) => {
  if (!pool || !orderId) return null;
  const orderResult = await pool.query('SELECT * FROM shop_orders WHERE id=$1 LIMIT 1', [orderId]);
  const row = orderResult.rows[0];
  if (!row) return null;
  const itemResult = await pool.query(
    `SELECT i.id, i.product_id AS "productId", i.title, i.sku,
      i.unit_price AS price, i.quantity, i.metadata, p.slug
     FROM shop_order_items i
     LEFT JOIN shop_products p ON p.id=i.product_id
     WHERE i.order_id=$1
     ORDER BY i.id`,
    [orderId],
  );
  const items = itemResult.rows.map((item) => ({
    ...item,
    price: Number(item.price),
    quantity: Number(item.quantity),
  }));
  return mapAdminOrder(row, items);
};

export const updateVendureOrderMetadata = async (orderId, vendureOrder) => {
  if (!pool || !orderId || !vendureOrder) return null;
  const metadata = {
    vendureOrderId: vendureOrder.id || null,
    vendureOrderCode: vendureOrder.code || null,
    vendureOrderState: vendureOrder.state || null,
    vendureCurrencyCode: vendureOrder.currencyCode || null,
    vendureTotalWithTax: vendureOrder.totalWithTax == null ? null : Number(vendureOrder.totalWithTax),
  };
  const result = await pool.query(
    'UPDATE shop_orders SET metadata=COALESCE(metadata,\'{}\'::jsonb) || $2::jsonb, updated_at=now() WHERE id=$1 RETURNING id',
    [orderId, JSON.stringify(metadata)],
  );
  if (!result.rowCount) return null;
  return getAdminOrderById(orderId);
};

export const updateAdminOrderStatus = async (orderId, status, metadata = {}) => {
  if (!pool || !orderId || !status) return null;
  const result = await pool.query(
    'UPDATE shop_orders SET status=$1, metadata=COALESCE(metadata,\'{}\'::jsonb) || $2::jsonb, updated_at=now() WHERE id=$3 RETURNING id',
    [status, JSON.stringify(metadata), orderId],
  );
  if (!result.rowCount) return null;
  return getAdminOrderById(orderId);
};

export const saveSelectionRequest = async (item) => {
  if (!pool) return null;
  await pool.query("INSERT INTO product_selection_requests(id,name,phone,message,appliance_model,part_size,status,source,metadata) VALUES($1,$2,$3,$4,$5,$6,'new',$7,$8::jsonb)", [item.id,item.name,item.phone,item.message||item.comment||null,item.applianceModel||null,item.partSize||null,item.source||'website',JSON.stringify({comment:item.comment||null})]);
  return item;
};

export const saveAnalyticsEvent = async (event) => {
  if (!pool) return null;
  await pool.query('INSERT INTO shop_analytics_events(event_type,session_id,product_id,search_query,source,value,metadata) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)', [event.eventType,event.sessionId||null,event.productId||null,event.searchQuery||null,event.source||'website',event.value==null?null:Number(event.value),JSON.stringify(event)]);
  return event;
};

export const quoteCheckout = async (items=[]) => {
  if (!pool) return null;
  if (!Array.isArray(items) || !items.length) return {ok:false,source:'neon',lines:[],unavailable:[],totalQuantity:0,subTotalWithTax:0,shippingWithTax:0,totalWithTax:0,currencyCode:'KZT',message:'Cart is empty'};
  const lines=[], unavailable=[];
  for (const item of Array.isArray(items)?items:[]) {
    const key=item.productId||item.slug||item.sku;
    const r=await pool.query("SELECT p.id,p.slug,p.title,p.sku,l.price,l.currency,l.stock_quantity FROM shop_products p LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website' WHERE p.is_active=true AND COALESCE(p.publication_status,'published')='published' AND (p.id=$1 OR p.slug=$1 OR p.sku=$2) LIMIT 1",[key,item.sku||null]);
    const product=r.rows[0], quantity=Math.max(1,Math.floor(Number(item.quantity)||1));
    if(!product || product.price==null) { unavailable.push({productId:key,title:item.title,reason:'not_found_or_unpriced'}); continue; }
    const stockQty=product.stock_quantity == null ? null : Number(product.stock_quantity), inStock=stockQty == null ? null : stockQty>=quantity;
    const line={productId:product.id,productSlug:product.slug,sku:product.sku,title:product.title,requestedQuantity:quantity,quantity,unitPrice:Number(product.price),lineTotal:Number(product.price)*quantity,currencyCode:product.currency||'KZT',stockQty,inStock,stockLevel:inStock===null?'UNKNOWN':inStock?'IN_STOCK':'OUT_OF_STOCK'};
    lines.push(line);
    if(inStock===false) unavailable.push({...line,reason:'insufficient_stock'});
  }
  const totalWithTax=lines.reduce((s,x)=>s+x.lineTotal,0);
  return {ok:unavailable.length===0 && lines.length===(Array.isArray(items)?items.length:0),source:'neon',lines,unavailable,totalQuantity:lines.reduce((s,x)=>s+x.quantity,0),subTotalWithTax:totalWithTax,shippingWithTax:0,totalWithTax,currencyCode:'KZT'};
};


// P2 admin CMS persistence. Public catalog queries intentionally remain separate
// and continue to expose only active, published, non-demo products.
export const listAdminProducts = async ({ limit = 200, includeDrafts = true } = {}) => {
  if (!pool) return null;
  const result = await pool.query(
    `SELECT p.*, c.title AS category_title, c.slug AS category_slug,
      COALESCE(json_agg(json_build_object(
        'channelId', scl.code, 'channelTitle', scl.title,
        'externalProductId', l.external_product_id, 'externalSku', l.external_sku,
        'externalUrl', l.external_url, 'title', l.title, 'description', l.description,
        'price', l.price, 'currency', l.currency, 'stockQty', l.stock_quantity,
        'syncStatus', l.sync_status, 'attributes', l.attributes
      )) FILTER (WHERE l.id IS NOT NULL), '[]'::json) AS channel_listings
    FROM shop_products p
    LEFT JOIN shop_categories c ON c.id=p.category_id
    LEFT JOIN product_channel_listings l ON l.product_id=p.id
    LEFT JOIN sales_channels scl ON scl.id=l.channel_id
    WHERE ($2::boolean OR COALESCE(p.publication_status,'published')='published')
    GROUP BY p.id,c.title,c.slug
    ORDER BY p.updated_at DESC
    LIMIT $1`,
    [Math.min(500, Math.max(1, Number(limit) || 200)), includeDrafts]
  );
  return result.rows.map(row => ({
    ...mapProduct(row),
    publicationStatus: row.publication_status || 'published',
    channelListings: row.channel_listings || [],
    isDemo: row.is_demo === true,
  }));
};

const makeAdminId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const cleanJsonArray = (value) => Array.isArray(value) ? value : [];
const cleanJsonObject = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export const saveAdminProduct = async (payload = {}, productId = null) => {
  if (!pool) return null;
  const title = String(payload.title || '').trim();
  const slug = String(payload.slug || '').trim().toLowerCase();
  if (!title || !slug) throw new Error('Название и slug обязательны');
  if (payload.price != null && (!Number.isFinite(Number(payload.price)) || Number(payload.price) < 0)) throw new Error('Некорректная цена');
  const id = productId || String(payload.id || makeAdminId('product'));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const fields = [
      payload.categoryId || null, title, slug, payload.sku || null, payload.description || null,
      payload.brand || null, payload.size || null, payload.material || null, payload.applianceType || null,
      JSON.stringify(cleanJsonObject(payload.specs)), JSON.stringify(cleanJsonArray(payload.compatibility)),
      JSON.stringify(cleanJsonArray(payload.analogs)), JSON.stringify(cleanJsonArray(payload.tags)),
      JSON.stringify(cleanJsonArray(payload.images)), payload.isActive !== false,
      payload.productType || null, payload.innerD ?? null, payload.outerD ?? null, payload.height ?? null,
      payload.unit || 'шт', payload.publicationStatus === 'published' ? 'published' : 'draft',
      payload.noImageApproved === true, payload.isDemo === true,
    ];
    if (productId) {
      const updated = await client.query(
        `UPDATE shop_products SET category_id=$1,title=$2,slug=$3,sku=$4,description=$5,brand=$6,size=$7,
          material=$8,appliance_type=$9,specs=$10::jsonb,compatibility=$11::jsonb,analogs=$12::jsonb,
          tags=$13::jsonb,images=$14::jsonb,is_active=$15,product_type=$16,inner_d=$17,outer_d=$18,
          height=$19,unit=$20,publication_status=$21,no_image_approved=$22,is_demo=$23,updated_at=now()
          WHERE id=$24 RETURNING id`,
        [...fields, id]
      );
      if (!updated.rowCount) throw new Error('Товар не найден');
    } else {
      await client.query(
        `INSERT INTO shop_products(id,category_id,title,slug,sku,description,brand,size,material,appliance_type,
          specs,compatibility,analogs,tags,images,is_active,product_type,inner_d,outer_d,height,unit,
          publication_status,no_image_approved,is_demo)
         VALUES($24,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,
          $15,$16,$17,$18,$19,$20,$21,$22,$23)`,
        [...fields, id]
      );
    }
    if (Array.isArray(payload.channelListings)) {
      for (const listing of payload.channelListings) {
        const channel = String(listing.channelId || '').toLowerCase();
        if (!['website','kaspi','halyk','forte'].includes(channel)) continue;
        const channelRow = await client.query('SELECT id FROM sales_channels WHERE code=$1 AND is_active=true LIMIT 1', [channel]);
        if (!channelRow.rows[0]) continue;
        const hasListingData = [listing.price, listing.stockQty, listing.externalUrl, listing.externalProductId, listing.externalSku, listing.title, listing.description].some(value => value !== '' && value != null);
        if (!hasListingData) {
          await client.query('DELETE FROM product_channel_listings WHERE product_id=$1 AND channel_id=$2', [id, channelRow.rows[0].id]);
          continue;
        }
        const price = listing.price === '' || listing.price == null ? null : Number(listing.price);
        if (price != null && (!Number.isFinite(price) || price < 0)) throw new Error(`Некорректная цена канала: ${channel}`);
        await client.query(
          `INSERT INTO product_channel_listings(product_id,channel_id,external_product_id,external_sku,external_url,
            title,description,price,currency,stock_quantity,sync_status,attributes)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)
           ON CONFLICT(product_id,channel_id) DO UPDATE SET
            external_product_id=EXCLUDED.external_product_id,external_sku=EXCLUDED.external_sku,
            external_url=EXCLUDED.external_url,title=EXCLUDED.title,description=EXCLUDED.description,
            price=EXCLUDED.price,currency=EXCLUDED.currency,stock_quantity=EXCLUDED.stock_quantity,
            sync_status=EXCLUDED.sync_status,attributes=EXCLUDED.attributes,updated_at=now()`,
          [id, channelRow.rows[0].id, listing.externalProductId || null, listing.externalSku || null,
            listing.externalUrl || null, listing.title || title, listing.description || null, price,
            listing.currency || 'KZT', listing.stockQty === '' || listing.stockQty == null ? null : Math.max(0, Math.floor(Number(listing.stockQty))),
            listing.syncStatus || 'draft', JSON.stringify(cleanJsonObject(listing.attributes))]
        );
      }
    }
    await client.query('COMMIT');
    const result = await listAdminProducts({ limit: 500, includeDrafts: true });
    return result.find(item => item.id === id) || null;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const removeAdminProduct = async (id) => {
  if (!pool) return null;
  const result = await pool.query("UPDATE shop_products SET is_active=false,publication_status='archived',updated_at=now() WHERE id=$1 RETURNING id", [id]);
  return result.rows[0] || null;
};

export const listAdminCategories = async () => {
  if (!pool) return null;
  const result = await pool.query('SELECT id,title,slug,description,image_url,sort_order,is_active,created_at,updated_at FROM shop_categories ORDER BY sort_order,title');
  return result.rows.map(row => ({ id:row.id,title:row.title,slug:row.slug,description:row.description,image:row.image_url,sortOrder:row.sort_order,isActive:row.is_active,createdAt:row.created_at,updatedAt:row.updated_at }));
};

export const saveAdminCategory = async (payload = {}, categoryId = null) => {
  if (!pool) return null;
  const title = String(payload.title || '').trim();
  const slug = String(payload.slug || '').trim().toLowerCase();
  if (!title || !slug) throw new Error('Название и slug категории обязательны');
  const id = categoryId || String(payload.id || makeAdminId('category'));
  const values = [title,slug,payload.description || null,payload.image || null,Number(payload.sortOrder) || 0,payload.isActive !== false,id];
  if (categoryId) {
    const result = await pool.query('UPDATE shop_categories SET title=$1,slug=$2,description=$3,image_url=$4,sort_order=$5,is_active=$6,updated_at=now() WHERE id=$7 RETURNING id', values);
    if (!result.rowCount) throw new Error('Категория не найдена');
  } else {
    await pool.query('INSERT INTO shop_categories(title,slug,description,image_url,sort_order,is_active,id) VALUES($1,$2,$3,$4,$5,$6,$7)', values);
  }
  const categories = await listAdminCategories();
  return categories.find(item => item.id === id) || null;
};

export const removeAdminCategory = async (id) => {
  if (!pool) return null;
  const result = await pool.query('UPDATE shop_categories SET is_active=false,updated_at=now() WHERE id=$1 RETURNING id', [id]);
  return result.rows[0] || null;
};

export const listAdminChangeHistory = async ({ entityType = null, entityId = null, limit = 100 } = {}) => {
  if (!pool) return null;
  const result = await pool.query(
    `SELECT id,entity_type,entity_id,action,actor,before_data,after_data,created_at
     FROM shop_admin_change_log
     WHERE ($1::text IS NULL OR entity_type=$1) AND ($2::text IS NULL OR entity_id=$2)
     ORDER BY created_at DESC LIMIT $3`,
    [entityType,entityId,Math.min(500,Math.max(1,Number(limit)||100))]
  );
  return result.rows;
};
