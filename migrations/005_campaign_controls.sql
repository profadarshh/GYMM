ALTER TABLE notifications ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_campaign_idx ON notifications(campaign_id);
