create table if not exists session_revocations (
  token_hash text primary key,
  account_id uuid references accounts(id) on delete cascade,
  reason text not null default 'signed_in_elsewhere',
  created_at timestamptz not null default now()
);
create index if not exists session_revocations_created_idx on session_revocations(created_at);
-- The roster view was created by earlier releases with different column
-- ordering. Recreate this derived view so PostgreSQL never attempts to rename
-- or drop existing view columns during deployment. No table data is removed.
drop view if exists roster;
create view roster as
select a.id,a.code,a.email,a.name,a.phone,a.notes,a.status,a.created_at,a.push,
  m.plan_name plan,m.plan_id,m.starts_on,m.expires_on,
  case when m.id is null then 'Unassigned' when m.starts_on>current_date then 'Upcoming' when m.expires_on<current_date then 'Expired' when m.expires_on<=current_date+30 then 'Expiring soon' else 'Active' end validity,
  a.avatar
from accounts a left join lateral(select * from memberships where member_id=a.id and not superseded order by created_at desc limit 1)m on true where a.role='member';
