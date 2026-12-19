-- P0 database integrity: index foreign-key columns used by deletes, joins and detail lookups.
-- PostgreSQL does not automatically create indexes for referencing foreign keys.
-- All indexes are additive and safe to apply repeatedly.

CREATE INDEX IF NOT EXISTS idx_shop_order_items_order_id
  ON shop_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_shop_order_items_product_id
  ON shop_order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_shop_cart_items_product_id
  ON shop_cart_items(product_id);
CREATE INDEX IF NOT EXISTS idx_catalog_import_rows_matched_product_id
  ON catalog_import_rows(matched_product_id);
CREATE INDEX IF NOT EXISTS idx_catalog_category_mappings_category_id
  ON catalog_category_mappings(category_id);
CREATE INDEX IF NOT EXISTS idx_product_source_observations_import_batch_id
  ON product_source_observations(import_batch_id);
