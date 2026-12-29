CREATE TABLE IF NOT EXISTS auth_throttle (
  throttle_key text PRIMARY KEY,
  window_started timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts >= 0)
);

CREATE TABLE IF NOT EXISTS advertisements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target uuid REFERENCES accounts(id) ON DELETE CASCADE,
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
  active boolean NOT NULL DEFAULT true,
  batch_size integer NOT NULL DEFAULT 50 CHECK(batch_size BETWEEN 1 AND 500),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS advertisements_live_idx ON advertisements(active, starts_at, ends_at);
CREATE TABLE IF NOT EXISTS advertisement_deliveries (
  advertisement_id uuid NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(advertisement_id, recipient_id)
);
