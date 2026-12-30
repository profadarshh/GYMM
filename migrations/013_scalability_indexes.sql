create index if not exists audit_events_id_desc_idx on audit_events(id desc);
create index if not exists delivery_jobs_next_attempt_id_idx on delivery_jobs(next_attempt_at, id);
create index if not exists deleted_member_history_deleted_at_id_idx on deleted_member_history(deleted_at desc, id);
create index if not exists attendance_gym_date_checked_in_idx on attendance(gym_date, checked_in_at desc);
create index if not exists accounts_role_created_idx on accounts(role, created_at desc, id);
