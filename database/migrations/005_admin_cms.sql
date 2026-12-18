-- P2 admin CMS: audit history and marketplace channel registry.
-- Additive and safe to apply repeatedly on the isolated Preview database.

CREATE TABLE IF NOT EXISTS shop_admin_change_log (
  id bigserial PRIMARY KEY,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('insert','update','delete')),
  actor text NOT NULL DEFAULT 'admin',
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_admin_change_log_entity
  ON shop_admin_change_log(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_admin_change_log_created
  ON shop_admin_change_log(created_at DESC);

CREATE OR REPLACE FUNCTION shop_log_admin_change() RETURNS trigger AS $$
DECLARE
  before_row jsonb;
  after_row jsonb;
  row_id text;
  entity text := TG_ARGV[0];
BEGIN
  IF TG_OP = 'INSERT' THEN
    after_row := to_jsonb(NEW);
    row_id := COALESCE(after_row->>'id', after_row->>'product_id', after_row->>'slug');
    INSERT INTO shop_admin_change_log(entity_type,entity_id,action,after_data)
    VALUES(entity,row_id,'insert',after_row);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    before_row := to_jsonb(OLD);
    after_row := to_jsonb(NEW);
    row_id := COALESCE(after_row->>'id', after_row->>'product_id', after_row->>'slug');
    INSERT INTO shop_admin_change_log(entity_type,entity_id,action,before_data,after_data)
    VALUES(entity,row_id,'update',before_row,after_row);
    RETURN NEW;
  ELSE
    before_row := to_jsonb(OLD);
    row_id := COALESCE(before_row->>'id', before_row->>'product_id', before_row->>'slug');
    INSERT INTO shop_admin_change_log(entity_type,entity_id,action,before_data)
    VALUES(entity,row_id,'delete',before_row);
    RETURN OLD;
  END IF;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_shop_products_admin_history ON shop_products;
CREATE TRIGGER trg_shop_products_admin_history
AFTER INSERT OR UPDATE OR DELETE ON shop_products
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('product');

DROP TRIGGER IF EXISTS trg_shop_categories_admin_history ON shop_categories;
CREATE TRIGGER trg_shop_categories_admin_history
AFTER INSERT OR UPDATE OR DELETE ON shop_categories
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('category');

DROP TRIGGER IF EXISTS trg_product_channel_listings_admin_history ON product_channel_listings;
CREATE TRIGGER trg_product_channel_listings_admin_history
AFTER INSERT OR UPDATE OR DELETE ON product_channel_listings
FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('channel_listing');

INSERT INTO sales_channels(id,code,title,is_active,settings)
VALUES
  ('halyk','halyk','Halyk Market',true,'{"currency":"KZT","checkout":"external"}'::jsonb),
  ('forte','forte','ForteMarket',true,'{"currency":"KZT","checkout":"external"}'::jsonb)
ON CONFLICT(code) DO UPDATE
SET title=EXCLUDED.title,is_active=true,settings=EXCLUDED.settings,updated_at=now();
