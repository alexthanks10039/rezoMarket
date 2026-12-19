-- Durable, resumable Kaspi catalog discovery jobs. This migration only creates
-- checkpoint storage; it does not start discovery or import any products.
CREATE TABLE IF NOT EXISTS kaspi_catalog_import_jobs (
  id text PRIMARY KEY,
  merchant_id text NOT NULL CHECK (merchant_id = '398005'),
  city_id text NOT NULL DEFAULT '750000000',
  status text NOT NULL DEFAULT 'ready'
    CHECK (status IN ('ready','running','waiting_rate_limit','completed','failed')),
  next_page integer NOT NULL DEFAULT 0 CHECK (next_page >= 0),
  product_offset integer NOT NULL DEFAULT 0 CHECK (product_offset >= 0),
  sample_limit integer NOT NULL DEFAULT 10 CHECK (sample_limit BETWEEN 1 AND 12),
  include_details boolean NOT NULL DEFAULT true,
  retry_at timestamptz,
  lease_expires_at timestamptz,
  last_batch_id text REFERENCES catalog_import_batches(id) ON DELETE SET NULL,
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_kaspi_import_jobs_status_retry
  ON kaspi_catalog_import_jobs(status, retry_at);
CREATE INDEX IF NOT EXISTS idx_kaspi_import_jobs_lease
  ON kaspi_catalog_import_jobs(status, lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_kaspi_import_jobs_updated
  ON kaspi_catalog_import_jobs(updated_at DESC);
