-- P2 media assets: database-backed uploads for isolated Preview.
CREATE TABLE IF NOT EXISTS shop_media_assets (
  id text PRIMARY KEY,
  filename text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','image/gif')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 4194304),
  content bytea NOT NULL,
  created_by text NOT NULL DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  is_deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_shop_media_assets_created ON shop_media_assets(created_at DESC);

DROP TRIGGER IF EXISTS trg_shop_media_assets_admin_history ON shop_media_assets;
CREATE TRIGGER trg_shop_media_assets_admin_history AFTER INSERT OR UPDATE OR DELETE ON shop_media_assets FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('media_asset');
