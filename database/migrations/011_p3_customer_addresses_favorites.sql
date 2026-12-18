-- P3.4: customer-owned delivery addresses and favorites.
CREATE TABLE IF NOT EXISTS shop_customer_addresses (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES shop_customers(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Основной',
  recipient_name text NOT NULL,
  phone text NOT NULL,
  city text NOT NULL,
  address text NOT NULL,
  postal_code text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shop_customer_addresses_customer
  ON shop_customer_addresses(customer_id, is_default DESC, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_customer_default_address
  ON shop_customer_addresses(customer_id) WHERE is_default=true;

CREATE TABLE IF NOT EXISTS shop_customer_favorites (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES shop_customers(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(customer_id,product_id)
);
CREATE INDEX IF NOT EXISTS idx_shop_customer_favorites_customer
  ON shop_customer_favorites(customer_id,created_at DESC);
