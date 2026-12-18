-- P2 continuation: persistent content CMS, order management and full admin audit coverage.
-- Additive migration. Apply to the isolated Preview branch first.

CREATE TABLE IF NOT EXISTS shop_content_pages (
  id text PRIMARY KEY,
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  content text NOT NULL DEFAULT '',
  seo_title text,
  seo_description text,
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft','published','archived')),
  is_active boolean NOT NULL DEFAULT true,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_content_pages_status
  ON shop_content_pages(publication_status, is_active, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_shop_orders_admin_created
  ON shop_orders(created_at DESC, status);

CREATE INDEX IF NOT EXISTS idx_selection_requests_admin_created
  ON product_selection_requests(created_at DESC, status);

DROP TRIGGER IF EXISTS trg_shop_orders_admin_history ON shop_orders;
CREATE TRIGGER trg_shop_orders_admin_history
AFTER INSERT OR UPDATE OR DELETE ON shop_orders
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('order');

DROP TRIGGER IF EXISTS trg_shop_store_settings_admin_history ON shop_store_settings;
CREATE TRIGGER trg_shop_store_settings_admin_history
AFTER INSERT OR UPDATE OR DELETE ON shop_store_settings
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('store_settings');

DROP TRIGGER IF EXISTS trg_sales_channels_admin_history ON sales_channels;
CREATE TRIGGER trg_sales_channels_admin_history
AFTER INSERT OR UPDATE OR DELETE ON sales_channels
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('sales_channel');

DROP TRIGGER IF EXISTS trg_selection_requests_admin_history ON product_selection_requests;
CREATE TRIGGER trg_selection_requests_admin_history
AFTER INSERT OR UPDATE OR DELETE ON product_selection_requests
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('selection_request');

DROP TRIGGER IF EXISTS trg_shop_content_pages_admin_history ON shop_content_pages;
CREATE TRIGGER trg_shop_content_pages_admin_history
AFTER INSERT OR UPDATE OR DELETE ON shop_content_pages
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('content_page');
