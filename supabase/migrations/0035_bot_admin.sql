-- Админка бота: Pro, выданный командой (plan_source = 'admin'), и отписка от рассылок для тех, кто просто писал боту.
alter table public.user_state drop constraint if exists user_state_plan_source_check;
alter table public.user_state add constraint user_state_plan_source_check check (plan_source in ('test', 'paid', 'coins', 'admin'));
alter table public.tg_contacts add column if not exists muted boolean not null default false;
alter table public.tg_contacts add column if not exists first_name text;
alter table public.tg_contacts add column if not exists created_at timestamptz not null default now();
