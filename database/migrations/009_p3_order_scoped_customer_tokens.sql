-- P3 security hardening: public checkout cannot prove phone ownership yet.
-- Restrict each customer bearer token to the exact order created in the same checkout.
ALTER TABLE shop_customer_access_tokens
  ADD COLUMN IF NOT EXISTS order_id text REFERENCES shop_orders(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_shop_customer_tokens_order
  ON shop_customer_access_tokens(order_id, expires_at)
  WHERE revoked_at IS NULL AND order_id IS NOT NULL;
