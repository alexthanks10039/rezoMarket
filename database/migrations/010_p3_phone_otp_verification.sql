-- P3.2/P3.4: phone ownership verification and customer-wide cabinet sessions.
ALTER TABLE shop_customers
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz;

ALTER TABLE shop_customer_access_tokens
  ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'order';
ALTER TABLE shop_customer_access_tokens
  DROP CONSTRAINT IF EXISTS shop_customer_access_tokens_scope_check;
ALTER TABLE shop_customer_access_tokens
  ADD CONSTRAINT shop_customer_access_tokens_scope_check CHECK (scope IN ('order','customer'));

CREATE TABLE IF NOT EXISTS shop_customer_otp_challenges (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES shop_customers(id) ON DELETE CASCADE,
  phone_normalized text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 5),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shop_otp_phone_created
  ON shop_customer_otp_challenges(phone_normalized,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_otp_expiry
  ON shop_customer_otp_challenges(expires_at) WHERE consumed_at IS NULL;
