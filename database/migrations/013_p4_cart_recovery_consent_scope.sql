-- P4.1: record consent for abandoned-cart follow-up separately from marketing consent.
ALTER TABLE shop_carts
  ADD COLUMN IF NOT EXISTS recovery_consent_at timestamptz;

COMMENT ON COLUMN shop_carts.recovery_consent_at IS
  'Timestamp of explicit consent to contact the customer about this specific abandoned cart. Does not grant marketing consent.';
