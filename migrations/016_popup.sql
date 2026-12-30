ALTER TABLE advertisements
  ADD COLUMN IF NOT EXISTS popup_image text,
  ADD COLUMN IF NOT EXISTS publication uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS single_popup ON advertisements ((true)) WHERE popup_image IS NOT NULL;
