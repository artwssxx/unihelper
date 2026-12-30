-- Поддержка: «Сообщить о проблеме» (сайт, мини-приложение Telegram, приложение для телефона).
-- Обращение ученика (тип, текст, скриншот по желанию, контекст: страница, платформа, версия приложения, язык) и переписка
-- с командой. Команда отвечает в боте (кнопки hd:*) или в админке; ученик видит ответы на /support.
-- Только service role (RLS без политик); скриншоты — закрытое хранилище support-files, ссылки только подписанные.

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bug', 'idea', 'question', 'payment')),
  text text not null check (char_length(text) between 1 and 2000),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  -- Страница (без ID и токенов), платформа web | tg | app, версия приложения, язык интерфейса.
  context jsonb not null default '{}'::jsonb,
  -- Путь в хранилище support-files (<user_id>/<id>.<ext>) или null.
  screenshot text,
  -- Снимок при создании — для карточки команде: имя из аккаунта и Telegram @username.
  user_name text check (user_name is null or char_length(user_name) <= 120),
  tg_username text check (tg_username is null or char_length(tg_username) <= 64),
  -- Карточки в личке команды бота: [{ chat_id, message_id }] — правим у всех сразу.
  staff_messages jsonb not null default '[]'::jsonb,
  closed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_user on public.support_tickets (user_id, created_at desc);
create index if not exists support_tickets_status on public.support_tickets (status, updated_at desc);

create table if not exists public.support_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author text not null check (author in ('user', 'staff')),
  text text not null check (char_length(text) between 1 and 4000),
  -- Кто ответил из команды (имя или @username) и откуда: bot | admin | site | app.
  by_name text check (by_name is null or char_length(by_name) <= 80),
  via text not null default 'site' check (via in ('bot', 'admin', 'site', 'app')),
  created_at timestamptz not null default now()
);
create index if not exists support_replies_ticket on public.support_replies (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_replies enable row level security;
revoke all on public.support_tickets, public.support_replies from anon, authenticated;
grant select, insert, update, delete on public.support_tickets, public.support_replies to service_role;

-- Скриншоты обращений: закрытое хранилище, только картинки до 4 МБ.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-files', 'support-files', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
