-- Подписка на новые ивенты в Telegram-боте: направления у контакта бота (null — не присылать, {any} — все направления).
alter table tg_contacts add column if not exists event_tags text[];
create index if not exists tg_contacts_event_subs on tg_contacts (telegram_id) where event_tags is not null;

-- Какие ивенты уже разосланы подписчикам: рассылка — один раз на ивент (первая публикация).
create table if not exists event_announcements (
  event_id text primary key,
  sent_at timestamptz not null default now(),
  recipients int not null default 0
);
alter table event_announcements enable row level security;
revoke all on event_announcements from anon, authenticated;
grant select, insert, update, delete on event_announcements to service_role;
