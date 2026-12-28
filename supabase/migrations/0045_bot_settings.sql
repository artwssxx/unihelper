-- Настройки функций бота (ключ → значение), например «Подарки-пожелания»: { enabled, mode }.
-- Только service role (RLS без политик).
create table if not exists public.bot_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bot_settings enable row level security;
