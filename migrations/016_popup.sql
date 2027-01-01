ALTER TABLE advertisements
  ADD COLUMN IF NOT EXISTS popup_image text,
  ADD COLUMN IF NOT EXISTS publication uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
-- Slot uniqueness is enforced by 019. Migrations are replayed on each startup.
