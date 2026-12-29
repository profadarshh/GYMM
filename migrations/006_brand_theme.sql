alter table gym_settings
  add column if not exists brand_color text not null default '#086347',
  add column if not exists brand_on_color text not null default '#FFFFFF',
  add column if not exists brand_name text not null default 'Green & White';
