import pg from 'pg';

const { Pool } = pg;
export const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000,
  ssl: process.env.DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
}) : null;

export const isDatabaseConfigured = () => Boolean(pool);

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

const selectProducts = `SELECT p.*, c.title AS category_title, c.slug AS category_slug, l.price, l.currency, l.stock_quantity, l.external_url, l.channel_id AS purchase_channel, l.price_observed_at, l.availability_observed_at FROM shop_products p LEFT JOIN shop_categories c ON c.id=p.category_id LEFT JOIN LATERAL (SELECT pcl.* FROM product_channel_listings pcl WHERE pcl.product_id=p.id AND pcl.channel_id IN ('website','kaspi') ORDER BY CASE WHEN pcl.channel_id='website' THEN 0 ELSE 1 END LIMIT 1) l ON true WHERE p.is_active=true AND p.is_demo=false AND COALESCE(p.publication_status,'published')='published'`;

export const listCategories = async () => {
  if (!pool) return null;
  const r = await pool.query("SELECT c.*, COUNT(p.id)::int AS products_count FROM shop_categories c LEFT JOIN shop_products p ON p.category_id=c.id AND p.is_active=true AND p.is_demo=false AND COALESCE(p.publication_status,'published')='published' WHERE c.is_active=true GROUP BY c.id ORDER BY c.sort_order,c.title");
  return r.rows.map(x => ({ ...x, productsCount: x.products_count }));
};

export const getCategoryBySlug = async (slug) => {
  if (!pool) return null;
  const r = await pool.query('SELECT * FROM shop_categories WHERE slug=$1 AND is_active=true LIMIT 1', [slug]);
  return r.rows[0] || null;
};

export const getCatalogFilters = async () => {
  if (!pool) return null;
  const r = await pool.query("SELECT p.brand,p.material,p.appliance_type,p.compatibility,l.price FROM shop_products p LEFT JOIN LATERAL (SELECT pcl.price FROM product_channel_listings pcl WHERE pcl.product_id=p.id AND pcl.channel_id IN ('website','kaspi') ORDER BY CASE WHEN pcl.channel_id='website' THEN 0 ELSE 1 END LIMIT 1) l ON true WHERE p.is_active=true AND p.is_demo=false AND COALESCE(p.publication_status,'published')='published'");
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
  const itemsResult = await pool.query("SELECT ci.id,ci.product_id,ci.quantity,p.title,p.slug,p.sku,l.price,l.currency FROM shop_cart_items ci JOIN shop_products p ON p.id=ci.product_id LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website' WHERE ci.session_id=$1 ORDER BY ci.created_at", [sessionId]);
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
  const found = await pool.query('SELECT id FROM shop_products WHERE (id=$1 OR slug=$1 OR sku=$1) AND is_active=true LIMIT 1', [productId]);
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
    const r=await pool.query("SELECT p.id,p.slug,p.title,p.sku,l.price,l.currency,l.stock_quantity FROM shop_products p LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website' WHERE p.is_active=true AND (p.id=$1 OR p.slug=$1 OR p.sku=$2) LIMIT 1",[key,item.sku||null]);
    const product=r.rows[0], quantity=Math.max(1,Math.floor(Number(item.quantity)||1));
    if(!product || product.price==null) { unavailable.push({productId:key,title:item.title,reason:'not_found_or_unpriced'}); continue; }
    const stockQty=Number(product.stock_quantity||0), inStock=stockQty>=quantity;
    const line={productId:product.id,productSlug:product.slug,sku:product.sku,title:product.title,requestedQuantity:quantity,quantity,unitPrice:Number(product.price),lineTotal:Number(product.price)*quantity,currencyCode:product.currency||'KZT',stockQty,inStock,stockLevel:inStock?'IN_STOCK':'OUT_OF_STOCK'};
    lines.push(line);
    if(!inStock) unavailable.push({...line,reason:'insufficient_stock'});
  }
  const totalWithTax=lines.reduce((s,x)=>s+x.lineTotal,0);
  return {ok:unavailable.length===0 && lines.length===(Array.isArray(items)?items.length:0),source:'neon',lines,unavailable,totalQuantity:lines.reduce((s,x)=>s+x.quantity,0),subTotalWithTax:totalWithTax,shippingWithTax:0,totalWithTax,currencyCode:'KZT'};
};
