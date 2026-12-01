alter table public.messages add column if not exists is_group boolean not null default false;
