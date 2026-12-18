-- P3.5: consent-aware cart recovery and repeat-purchase manager automation.
ALTER TABLE shop_customers
  ADD COLUMN IF NOT EXISTS marketing_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_consent_pending_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_consent_source text,
  ADD COLUMN IF NOT EXISTS marketing_unsubscribed_at timestamptz;

ALTER TABLE shop_carts
  ADD COLUMN IF NOT EXISTS customer_id text REFERENCES shop_customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_contact_phone text,
  ADD COLUMN IF NOT EXISTS recovery_contact_email text,
  ADD COLUMN IF NOT EXISTS recovery_state text NOT NULL DEFAULT 'none'
    CHECK (recovery_state IN ('none','eligible','task_created','converted','suppressed')),
  ADD COLUMN IF NOT EXISTS recovery_task_created_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_shop_carts_recovery_due
  ON shop_carts(updated_at) WHERE recovery_state='eligible' AND customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS shop_manager_tasks (
  id text PRIMARY KEY,
  customer_id text REFERENCES shop_customers(id) ON DELETE SET NULL,
  cart_session_id text REFERENCES shop_carts(session_id) ON DELETE SET NULL,
  order_id text REFERENCES shop_orders(id) ON DELETE SET NULL,
  task_type text NOT NULL CHECK (task_type IN ('abandoned_cart','repeat_purchase','customer_reactivation')),
  title text NOT NULL,
  description text,
  due_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done','cancelled')),
  assigned_manager_id text,
  dedupe_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shop_manager_tasks_queue
  ON shop_manager_tasks(status,due_at,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_manager_tasks_customer
  ON shop_manager_tasks(customer_id,created_at DESC);

DROP TRIGGER IF EXISTS trg_shop_manager_tasks_admin_history ON shop_manager_tasks;
CREATE TRIGGER trg_shop_manager_tasks_admin_history AFTER INSERT OR UPDATE OR DELETE
  ON shop_manager_tasks FOR EACH ROW EXECUTE FUNCTION shop_log_admin_change('manager_task');


-- Keep the cart inactivity clock accurate when any line is added, changed or removed.
CREATE OR REPLACE FUNCTION shop_touch_cart_activity() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE shop_carts SET updated_at=now() WHERE session_id=OLD.session_id;
    RETURN OLD;
  END IF;
  UPDATE shop_carts SET updated_at=now() WHERE session_id=NEW.session_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_shop_cart_activity ON shop_cart_items;
CREATE TRIGGER trg_shop_cart_activity
  AFTER INSERT OR UPDATE OR DELETE ON shop_cart_items
  FOR EACH ROW EXECUTE FUNCTION shop_touch_cart_activity();
