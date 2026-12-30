alter table accounts add column if not exists code text unique, add column if not exists notes text default '', add column if not exists push boolean default false;
alter table plans add column if not exists months int default 0;
create unique index if not exists plan_name_idx on plans(lower(name));
alter table gym_settings add column if not exists accuracy int default 50, add column if not exists contact text, add column if not exists reminders text default '30,15,7,3,1,0';
alter table qr_codes add column if not exists payload text;
create unique index if not exists singleqr on qr_codes((true)) where revoked_at is null;
alter table memberships add column if not exists superseded boolean default false,add column if not exists action text default 'Assigned';
create index if not exists dates on attendance(gym_date);
create table if not exists devices(token text primary key, sid text references sessions(token_hash) on delete cascade);
create table if not exists campaigns(id uuid primary key default gen_random_uuid(), target uuid references accounts, title text, body text, due timestamptz, sent timestamptz);
create table if not exists migration_flags(name text primary key);
drop view if exists roster;
create view roster as
select a.id,a.code,a.email,a.name,a.phone,a.notes,a.status,a.created_at,a.push,m.plan_name plan,m.plan_id,m.starts_on,m.expires_on,
case when m.id is null then 'Unassigned' when m.starts_on>current_date then 'Upcoming' when m.expires_on<current_date then 'Expired' when m.expires_on<=current_date+30 then 'Expiring soon' else 'Active' end validity
from accounts a left join lateral(select * from memberships where member_id=a.id and not superseded order by created_at desc limit 1)m on true where a.role='member';
