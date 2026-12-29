-- Вход в приложение для телефона через Telegram-бота: приложение создаёт запрос (секрет хранится только хешем),
-- ученик подтверждает его кнопкой в боте, приложение один раз забирает вход (статус used). Только service role.
create table if not exists public.app_login_requests (
  id text primary key check (char_length(id) = 22),
  secret_hash text not null check (char_length(secret_hash) = 64),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied', 'used')),
  telegram_id bigint,
  tg_user jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz
);
create index if not exists app_login_requests_created_idx on public.app_login_requests(created_at);
alter table public.app_login_requests enable row level security;
