-- Persist copied Kaspi product images in the REZO database for the first end-to-end import.
-- Object storage can replace this table later without changing the product image URL contract.
CREATE TABLE IF NOT EXISTS shop_product_media (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
  source_url text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  sha256 char(64) NOT NULL,
  content bytea NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id, sha256)
);
CREATE INDEX IF NOT EXISTS idx_shop_product_media_product
  ON shop_product_media(product_id, sort_order);
