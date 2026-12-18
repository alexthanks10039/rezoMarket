-- REZO MARKET initial persistent commerce schema for Neon PostgreSQL.
-- Idempotent migration: safe to apply more than once.

CREATE TABLE IF NOT EXISTS shop_categories (
  id text PRIMARY KEY, title text NOT NULL, slug text NOT NULL UNIQUE, description text,
  image_url text, sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shop_products (
  id text PRIMARY KEY, category_id text REFERENCES shop_categories(id) ON DELETE SET NULL,
  title text NOT NULL, slug text NOT NULL UNIQUE, sku text, description text, brand text, size text,
  material text, appliance_type text, specs jsonb NOT NULL DEFAULT '{}'::jsonb,
  compatibility jsonb NOT NULL DEFAULT '[]'::jsonb, analogs jsonb NOT NULL DEFAULT '[]'::jsonb,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb, images jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales_channels (
  id text PRIMARY KEY, code text NOT NULL UNIQUE, title text NOT NULL,
  is_active boolean NOT NULL DEFAULT true, settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_channel_listings (
  id bigserial PRIMARY KEY, product_id text NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
  channel_id text NOT NULL REFERENCES sales_channels(id) ON DELETE CASCADE,
  external_product_id text, external_sku text, external_url text, title text, description text,
  category text, attributes jsonb NOT NULL DEFAULT '{}'::jsonb, price numeric(14,2),
  currency char(3) NOT NULL DEFAULT 'KZT', stock_quantity integer,
  sync_status text NOT NULL DEFAULT 'draft', last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id, channel_id), UNIQUE(channel_id, external_product_id)
);

CREATE TABLE IF NOT EXISTS shop_orders (
  id text PRIMARY KEY, customer_name text NOT NULL, phone text NOT NULL, city text,
  contact_method text, delivery_method text, comment text, status text NOT NULL DEFAULT 'new',
  currency char(3) NOT NULL DEFAULT 'KZT', total_amount numeric(14,2) NOT NULL DEFAULT 0,
  source text, metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shop_order_items (
  id bigserial PRIMARY KEY, order_id text NOT NULL REFERENCES shop_orders(id) ON DELETE CASCADE,
  product_id text REFERENCES shop_products(id) ON DELETE SET NULL, title text NOT NULL, sku text,
  unit_price numeric(14,2) NOT NULL, quantity integer NOT NULL CHECK (quantity > 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS product_selection_requests (
  id text PRIMARY KEY, name text NOT NULL, phone text NOT NULL, message text,
  appliance_model text, part_size text, status text NOT NULL DEFAULT 'new', source text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shop_analytics_events (
  id bigserial PRIMARY KEY, event_type text NOT NULL, session_id text, product_id text,
  search_query text, source text, value numeric(14,2), metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_products_category ON shop_products(category_id);
CREATE INDEX IF NOT EXISTS idx_shop_products_active ON shop_products(is_active);
CREATE INDEX IF NOT EXISTS idx_channel_listings_external ON product_channel_listings(channel_id, external_product_id);
CREATE INDEX IF NOT EXISTS idx_shop_orders_created ON shop_orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_orders_status ON shop_orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_selection_requests_status ON product_selection_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_event_created ON shop_analytics_events(event_type, created_at DESC);
