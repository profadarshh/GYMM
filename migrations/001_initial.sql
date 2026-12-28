BEGIN;
CREATE TABLE IF NOT EXISTS gym_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), name text NOT NULL,
 timezone text NOT NULL DEFAULT 'Asia/Kolkata', currency text NOT NULL DEFAULT 'INR',
 address text, latitude double precision CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 radius_m integer NOT NULL DEFAULT 120 CHECK(radius_m BETWEEN 10 AND 1000)
);
CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY, email text NOT NULL UNIQUE CHECK(email=lower(email)),
 name text NOT NULL, role text NOT NULL CHECK(role IN ('admin','member')),
 password_hash text, status text NOT NULL CHECK(status IN ('pending','active','suspended','deactivated','archived')),
 phone text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS plans (
 id uuid PRIMARY KEY, name text NOT NULL, duration_days integer NOT NULL CHECK(duration_days>0),
 price_paise bigint NOT NULL CHECK(price_paise>=0), archived boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS memberships (
 id uuid PRIMARY KEY, member_id uuid NOT NULL REFERENCES accounts(id), plan_id uuid REFERENCES plans(id),
 plan_name text NOT NULL, price_paise bigint NOT NULL CHECK(price_paise>=0),
 starts_on date NOT NULL, expires_on date NOT NULL CHECK(expires_on>=starts_on),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membership_member_dates ON memberships(member_id,expires_on);
CREATE TABLE IF NOT EXISTS attendance (
 id uuid PRIMARY KEY, member_id uuid NOT NULL REFERENCES accounts(id), gym_date date NOT NULL,
 checked_in_at timestamptz NOT NULL DEFAULT now(), method text NOT NULL CHECK(method IN ('qr','manual')),
 actor_id uuid NOT NULL REFERENCES accounts(id), reason text,
 UNIQUE(member_id,gym_date)
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts(id), expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS account_tokens (
 token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts(id),
 purpose text NOT NULL CHECK(purpose IN ('activation','reset')), expires_at timestamptz NOT NULL, used_at timestamptz
);
CREATE TABLE IF NOT EXISTS qr_codes (
 id uuid PRIMARY KEY, payload_hash text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);
CREATE TABLE IF NOT EXISTS audit_events (
 id bigserial PRIMARY KEY, actor_id uuid REFERENCES accounts(id), operation text NOT NULL,
 target_id text, before_data jsonb, after_data jsonb, reason text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
 id uuid PRIMARY KEY, recipient_id uuid NOT NULL REFERENCES accounts(id), title text NOT NULL,
 body text NOT NULL, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS delivery_jobs (
 id uuid PRIMARY KEY, channel text NOT NULL CHECK(channel IN ('email','push')), dedupe_key text UNIQUE,
 payload jsonb NOT NULL, status text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0,
 next_attempt_at timestamptz NOT NULL DEFAULT now(), last_error text
);
COMMIT;
