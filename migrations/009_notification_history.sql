alter table notifications add column if not exists deleted_at timestamptz;
alter table notifications add column if not exists deleted_by uuid references accounts(id);
alter table campaigns add column if not exists created_at timestamptz not null default now();
alter table campaigns add column if not exists updated_at timestamptz;
alter table campaigns add column if not exists deleted_at timestamptz;
alter table campaigns add column if not exists deleted_by uuid references accounts(id);
create index if not exists notifications_history_idx on notifications(recipient_id,created_at,deleted_at);
