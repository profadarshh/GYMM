alter table attendance drop constraint if exists attendance_member_id_gym_date_key;
alter table attendance alter column actor_id drop not null;
alter table attendance add column if not exists auto_closed boolean not null default false;
create unique index if not exists one_active_visit_per_day on attendance(member_id,gym_date) where checked_out_at is null;
create index if not exists attendance_history on attendance(member_id,gym_date desc);
create index if not exists renewal_history on memberships(created_at) where action='renew';
alter table invoices add column if not exists membership_id uuid unique references memberships on delete set null;
create index if not exists open_invoice_due on invoices(due_on,member_id) where voided_at is null;
create table if not exists staff_access(
 account_id uuid primary key references accounts on delete cascade,
 reception boolean not null, reporting boolean not null);
create table if not exists followup_settings(
 singleton boolean primary key default true check(singleton), enabled boolean not null default false);
insert into followup_settings(singleton) values(true) on conflict do nothing;
create table if not exists followup_history(
 member_id uuid references accounts on delete cascade, category text, event_key text,
 sent_on date not null default current_date, primary key(member_id, category, event_key));
create table if not exists scheduled_runs(task text primary key, next_run timestamptz not null);
