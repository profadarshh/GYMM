alter table gym_settings alter column name drop not null;
with applied as (
  insert into migration_flags values ('optional_gym_name_cleanup')
  on conflict do nothing
  returning name
)
update gym_settings
   set name = null
 where lower(trim(name)) in ('muscle factory', 'algions gym', 'gymm')
   and exists (select 1 from applied);
