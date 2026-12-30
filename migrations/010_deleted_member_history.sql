create table if not exists deleted_member_history (
  id uuid primary key,
  deleted_at timestamptz not null default now(),
  deleted_by uuid references accounts(id) on delete set null,
  snapshot jsonb not null
);
create index if not exists deleted_member_history_date_idx on deleted_member_history(deleted_at desc);
