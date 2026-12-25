-- Reconcile catalog columns required by the current backend.
-- Migration 004 introduced these fields, but the Vercel-connected database
-- reports that some of them are missing. Keep this additive and safe to rerun.

ALTER TABLE shop_products
  ADD COLUMN IF NOT EXISTS publication_status text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS no_image_approved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS source text;

ALTER TABLE product_channel_listings
  ADD COLUMN IF NOT EXISTS price_observed_at timestamptz,
  ADD COLUMN IF NOT EXISTS availability_observed_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_source_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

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
