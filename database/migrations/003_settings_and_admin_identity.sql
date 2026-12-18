-- REZO MARKET: store configuration and migrated administrator identity.
CREATE TABLE IF NOT EXISTS shop_store_settings (
  id text PRIMARY KEY DEFAULT 'default',
  company_name text, phone text, whatsapp text, telegram text, email text, address text,
  working_hours text, manager_name text, demo_mode boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO shop_store_settings(id,demo_mode) VALUES('default',true) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS shop_admin_users (
  id text PRIMARY KEY, email text NOT NULL UNIQUE, role text NOT NULL DEFAULT 'admin',
  auth_provider text NOT NULL DEFAULT 'base44', auth_status text NOT NULL DEFAULT 'password_reset_required',
  external_user_id text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO shop_admin_users(id,email,role,auth_provider,auth_status,external_user_id)
VALUES('base44-admin-6b255c143cbd0bf81c64f512','alexthanks10039@gmail.com','admin','base44','password_reset_required','6b255c143cbd0bf81c64f512')
ON CONFLICT(email) DO UPDATE SET role='admin',auth_provider='base44',auth_status='password_reset_required',external_user_id=EXCLUDED.external_user_id,updated_at=now();
