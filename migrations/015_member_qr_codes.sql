CREATE TABLE IF NOT EXISTS member_qr_codes (
  member_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS member_qr_active_idx ON member_qr_codes(member_id, expires_at)
  WHERE revoked_at IS NULL;
