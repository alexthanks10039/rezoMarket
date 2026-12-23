-- P0 catalog source identity, safe imports and observation history.
ALTER TABLE shop_products
  ADD COLUMN IF NOT EXISTS publication_status text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS no_image_approved boolean NOT NULL DEFAULT false;

ALTER TABLE product_channel_listings
  ADD COLUMN IF NOT EXISTS price_observed_at timestamptz,
  ADD COLUMN IF NOT EXISTS availability_observed_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_source_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Older installations may already have this constraint even when the
-- migration ledger does not contain 004. Check the target table as well as
-- the name so the migration is safe on both fresh and pre-existing schemas.
DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'shop_products_publication_status_check'
      AND conrelid = 'shop_products'::regclass
  ) THEN
    ALTER TABLE shop_products
      ADD CONSTRAINT shop_products_publication_status_check
      CHECK (publication_status IN ('draft','published','archived'));
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS catalog_import_batches (
  id text PRIMARY KEY,
  source_platform text NOT NULL,
  source_url text,
  status text NOT NULL DEFAULT 'preview'
    CHECK (status IN ('preview','approved','approved_with_warnings','failed')),
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  operator text NOT NULL DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);

CREATE TABLE IF NOT EXISTS catalog_import_rows (
  id bigserial PRIMARY KEY,
  batch_id text NOT NULL REFERENCES catalog_import_batches(id) ON DELETE CASCADE,
  row_number integer NOT NULL,
  source_external_id text,
  source_url text,
  normalized_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  action text NOT NULL CHECK (action IN ('create','update','unchanged','duplicate','invalid','imported','skipped')),
  errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  matched_product_id text REFERENCES shop_products(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch_id,row_number)
);

CREATE TABLE IF NOT EXISTS catalog_category_mappings (
  id bigserial PRIMARY KEY,
  source_platform text NOT NULL,
  source_category text NOT NULL,
  category_id text NOT NULL REFERENCES shop_categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_platform,source_category)
);

CREATE TABLE IF NOT EXISTS product_source_observations (
  id bigserial PRIMARY KEY,
  listing_id bigint NOT NULL REFERENCES product_channel_listings(id) ON DELETE CASCADE,
  import_batch_id text REFERENCES catalog_import_batches(id) ON DELETE SET NULL,
  price numeric(14,2),
  currency char(3) NOT NULL DEFAULT 'KZT',
  stock_quantity integer,
  observed_at timestamptz NOT NULL DEFAULT now(),
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_catalog_import_batches_created
  ON catalog_import_batches(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_catalog_import_rows_batch
  ON catalog_import_rows(batch_id,row_number);
CREATE INDEX IF NOT EXISTS idx_product_source_observations_listing
  ON product_source_observations(listing_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_catalog_category_mappings_source
  ON catalog_category_mappings(source_platform,source_category);

INSERT INTO sales_channels(id,code,title,is_active,settings)
VALUES('kaspi','kaspi','Kaspi Магазин',true,'{"currency":"KZT","checkout":"external"}'::jsonb)
ON CONFLICT(code) DO UPDATE SET title=EXCLUDED.title,is_active=true,settings=EXCLUDED.settings,updated_at=now();
