-- Команда Telegram-бота: админы и модераторы (выдаются в админке), черновики ивентов, журнал действий,
-- публичное хранилище обложек ивентов. Доступ только через service role (RLS без политик).

create table if not exists public.bot_staff (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint unique,
  username text unique,              -- без @, в нижнем регистре; привязывается к telegram_id при первом сообщении
  role text not null check (role in ('admin', 'moderator')),
  label text not null default '',
  added_by text not null default 'admin-panel',
  created_at timestamptz not null default now(),
  check (telegram_id is not null or username is not null)
);
alter table public.bot_staff enable row level security;

create table if not exists public.bot_drafts (
  telegram_id bigint primary key,
  kind text not null default 'event',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bot_drafts enable row level security;

create table if not exists public.bot_actions (
  id bigserial primary key,
  telegram_id bigint not null,
  role text not null,
  action text not null,
  ref text,
  at timestamptz not null default now()
);
create index if not exists bot_actions_ref_idx on public.bot_actions(action, ref);
alter table public.bot_actions enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
