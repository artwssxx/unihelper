-- Ошибки приложения для телефона: только техническое (версия, экран-маршрут, текст ошибки и стек без личных данных),
-- без пользователя и устройства. Пишет только сервер (/api/app/report), читают админы через service role.
create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  app_version text not null default '' check (char_length(app_version) <= 20),
  platform text not null default '' check (char_length(platform) <= 20),
  screen text not null default '' check (char_length(screen) <= 120),
  fatal boolean not null default false,
  message text not null check (char_length(message) <= 500),
  stack text not null default '' check (char_length(stack) <= 4000)
);
create index if not exists app_errors_created_idx on public.app_errors(created_at desc);
alter table public.app_errors enable row level security;
