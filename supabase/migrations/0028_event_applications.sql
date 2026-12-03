-- Заявки на ивенты UniHelper (registrationMode = "application"): форма из полей админки, согласия, оплата с чеком.
-- Заявку рассматривает владелец ивента в Telegram-боте (или админ на сайте): статус, ответ, история. Уведомления — на сайт и в бота.
-- Все таблицы — только service role (RLS без политик); файлы — закрытое хранилище event-receipts.

create table if not exists event_applications (
  id uuid primary key default gen_random_uuid(),
  event_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'submitted'
    check (status in ('submitted', 'in_review', 'needs_info', 'accepted', 'waitlist', 'rejected', 'cancelled')),
  answers jsonb not null default '{}'::jsonb,
  consents jsonb not null default '{}'::jsonb,
  files jsonb not null default '[]'::jsonb,
  payment jsonb,
  reply text,
  history jsonb not null default '[]'::jsonb,
  owner_tg bigint,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);
create index if not exists event_applications_event on event_applications (event_id, status);
create index if not exists event_applications_user on event_applications (user_id);
create index if not exists event_applications_undelivered on event_applications (event_id) where delivered_at is null;

-- Уведомления на сайте (колокольчик): ответы по заявкам и другие события аккаунта.
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on notifications (user_id, created_at desc);

-- Кто писал боту: @username → Telegram ID (владельца ивента можно указать по @username), и ожидание ответа на заявку.
create table if not exists tg_contacts (
  telegram_id bigint primary key,
  username text,
  reply_app uuid references event_applications(id) on delete set null,
  reply_until timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists tg_contacts_username on tg_contacts (lower(username));

alter table event_applications enable row level security;
alter table notifications enable row level security;
alter table tg_contacts enable row level security;
revoke all on event_applications, notifications, tg_contacts from anon, authenticated;
grant select, insert, update, delete on event_applications, notifications, tg_contacts to service_role;

-- Чеки и файлы заявок: закрытое хранилище (ссылки только подписанные, на время).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-receipts', 'event-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
