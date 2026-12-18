import pg from 'pg';

const { Pool } = pg;
const pool = process.env.DATABASE_URL ? new Pool({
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
  currency: r.currency || 'KZT', inStock: Number(r.stock_quantity || 0) > 0,
  stockQty: Number(r.stock_quantity || 0), size: r.size, material: r.material,
  applianceType: r.appliance_type, specs: r.specs || {}, compatibility: r.compatibility || [],
  analogs: r.analogs || [], tags: r.tags || [], images: r.images || [],
  isActive: r.is_active, isDemo: r.is_demo === true, productType: r.product_type,
  innerD: r.inner_d == null ? null : Number(r.inner_d),
  outerD: r.outer_d == null ? null : Number(r.outer_d),
  height: r.height == null ? null : Number(r.height), unit: r.unit || 'шт',
  category: r.category_id ? { id: r.category_id, title: r.category_title, slug: r.category_slug } : null,
  createdAt: r.created_at, updatedAt: r.updated_at,
});

const selectProducts = "SELECT p.*, c.title AS category_title, c.slug AS category_slug, l.price, l.currency, l.stock_quantity FROM shop_products p LEFT JOIN shop_categories c ON c.id=p.category_id LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website' WHERE p.is_active=true";

export const listCategories = async () => {
  if (!pool) return null;
  const r = await pool.query("SELECT c.*, COUNT(p.id)::int AS products_count FROM shop_categories c LEFT JOIN shop_products p ON p.category_id=c.id AND p.is_active=true WHERE c.is_active=true GROUP BY c.id ORDER BY c.sort_order,c.title");
  return r.rows.map(x => ({ ...x, productsCount: x.products_count }));
};

export const getCategoryBySlug = async (slug) => {
  if (!pool) return null;
  const r = await pool.query('SELECT * FROM shop_categories WHERE slug=$1 AND is_active=true LIMIT 1', [slug]);
  return r.rows[0] || null;
};

export const getCatalogFilters = async () => {
  if (!pool) return null;
  const r = await pool.query("SELECT p.brand,p.material,p.appliance_type,p.compatibility,l.price FROM shop_products p LEFT JOIN product_channel_listings l ON l.product_id=p.id AND l.channel_id='website' WHERE p.is_active=true");
  if (!r.rows.length) return null;
  const unique = a => [...new Set(a.flat().filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b,'ru'));
  const prices = r.rows.map(x=>Number(x.price)).filter(Number.isFinite);
  return { brands:unique(r.rows.map(x=>x.brand)), materials:unique(r.rows.map(x=>x.material)), applianceTypes:unique(r.rows.map(x=>x.appliance_type)), compatibility:unique(r.rows.map(x=>x.compatibility||[])), minPrice:prices.length?Math.min(...prices):0, maxPrice:prices.length?Math.max(...prices):0 };
};

export const searchCatalog = async (filters = {}) => {
  if (!pool) return null;
  const r = await pool.query(selectProducts + ' ORDER BY p.title');
  if (!r.rows.length) return null;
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
  if(String(filters.inStock).toLowerCase()==='false') items=items.filter(x=>!x.inStock);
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
