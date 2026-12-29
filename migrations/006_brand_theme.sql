alter table gym_settings
  add column if not exists brand_color text not null default '#C5F529',
  add column if not exists brand_on_color text not null default '#141719',
  add column if not exists brand_name text not null default 'Athletic Lime';
