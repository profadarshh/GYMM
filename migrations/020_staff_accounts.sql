-- Existing accounts and member-linked access stay unchanged.
alter table accounts drop constraint if exists accounts_role_check;
alter table accounts add constraint accounts_role_check check (role in ('admin','member','staff'));
