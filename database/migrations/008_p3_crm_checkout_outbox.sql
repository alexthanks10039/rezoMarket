-- P3: durable customer CRM, account access and notification outbox. Preview-only rollout.
ALTER TABLE shop_orders
  ADD COLUMN IF NOT EXISTS customer_id text,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS manager_id text,
  ADD COLUMN IF NOT EXISTS tracking_token_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_orders_idempotency
  ON shop_orders(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_shop_orders_customer_created
  ON shop_orders(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS shop_customers (
  id text PRIMARY KEY,
  full_name text NOT NULL,
  phone text NOT NULL,
  phone_normalized text NOT NULL UNIQUE,
  email text,
  city text,
  preferred_contact text,
  notes text,
  total_orders integer NOT NULL DEFAULT 0,
  total_spent numeric(14,2) NOT NULL DEFAULT 0,
  last_order_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shop_customers_name ON shop_customers USING gin (to_tsvector('simple', full_name));
CREATE INDEX IF NOT EXISTS idx_shop_customers_phone ON shop_customers(phone_normalized);
ALTER TABLE shop_customers ADD COLUMN IF NOT EXISTS manager_id text;

CREATE TABLE IF NOT EXISTS shop_customer_notes (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES shop_customers(id) ON DELETE CASCADE,
  order_id text REFERENCES shop_orders(id) ON DELETE SET NULL,
  body text NOT NULL,
  created_by text NOT NULL DEFAULT 'manager',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shop_customer_notes_customer ON shop_customer_notes(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS shop_customer_access_tokens (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES shop_customers(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_shop_customer_tokens_active ON shop_customer_access_tokens(token_hash, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS shop_notification_outbox (
  id text PRIMARY KEY,
  event_type text NOT NULL,
  aggregate_id text NOT NULL,
  channel text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_type, aggregate_id, channel)
);
CREATE INDEX IF NOT EXISTS idx_shop_outbox_retry ON shop_notification_outbox(status, next_attempt_at, created_at);

DROP TRIGGER IF EXISTS trg_shop_customers_admin_history ON shop_customers;
CREATE TRIGGER trg_shop_customers_admin_history AFTER INSERT OR UPDATE OR DELETE ON shop_customers FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('customer');
DROP TRIGGER IF EXISTS trg_shop_customer_notes_admin_history ON shop_customer_notes;
CREATE TRIGGER trg_shop_customer_notes_admin_history AFTER INSERT OR UPDATE OR DELETE ON shop_customer_notes FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('customer_note');
