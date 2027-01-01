alter table gym_settings add column if not exists member_checkout boolean not null default false;
alter table advertisements add column if not exists popup_slot smallint;
update advertisements set popup_slot=1 where popup_image is not null and popup_slot is null;
alter table advertisements drop constraint if exists valid_popup_slot;
alter table advertisements add constraint valid_popup_slot check (
  (popup_image is null and popup_slot is null) or
  (popup_image is not null and popup_slot is not null and popup_slot between 1 and 3)
);
create unique index if not exists one_image_per_slot on advertisements(popup_slot) where popup_image is not null;
drop index if exists single_popup;
