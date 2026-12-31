create table if not exists user_preferences (
 account_id uuid primary key references accounts on delete cascade,
 settings jsonb not null, updated_at timestamptz not null default now()
);
create table if not exists invoices (
 id bigint generated always as identity primary key,
 request_id uuid unique not null,
 member_id uuid references accounts on delete set null,
 member_name text not null, member_code text, gym_name text not null,
 description text not null, amount integer not null check(amount > 0),
 issued_at timestamptz not null default now(), due_on date not null,
 created_by uuid not null references accounts, voided_at timestamptz
);
create index if not exists invoices_member_idx on invoices(member_id,id desc);
create table if not exists payments (
 id bigint generated always as identity primary key,
 request_id uuid unique not null, invoice_id bigint not null references invoices,
 amount integer not null check(amount > 0), method text not null check(method in ('Cash','UPI','Card','Transfer')),
 reference text, paid_at timestamptz not null default now(), created_by uuid not null references accounts
);
create index if not exists payments_invoice_idx on payments(invoice_id,id);
create index if not exists payments_time_idx on payments(paid_at);
alter table attendance add column if not exists checked_out_at timestamptz;
create index if not exists current_membership_idx on memberships(member_id,created_at desc) where not superseded;
create index if not exists notifications_recipient_time_idx on notifications(recipient_id,created_at desc);
