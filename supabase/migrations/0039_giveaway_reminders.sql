-- Ручные напоминания о розыгрыше в чате (lib/server/tgGiveaways.ts, remind): не чаще раза в 10 минут,
-- прошлое напоминание удаляется при следующем.
alter table public.tg_giveaways add column if not exists reminded_at timestamptz;
alter table public.tg_giveaways add column if not exists reminder_msg bigint;
alter table public.tg_giveaways add column if not exists reminders int not null default 0;

-- Ссылка «вступить в чат» для тех, кто нажал «Участвовать», но не в чате (у закрытых чатов — ссылка бота).
alter table public.tg_groups add column if not exists join_link text;
