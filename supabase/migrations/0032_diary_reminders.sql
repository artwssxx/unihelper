-- Напоминание в Telegram об уроках на завтра (по дневнику eMaktab/EMIS): включает ученик командой /remind.
alter table public.user_state add column if not exists tg_diary_remind boolean not null default false;
alter table public.user_state add column if not exists tg_diary_reminded_on date;
create index if not exists user_state_diary_remind on public.user_state (tg_diary_remind) where tg_diary_remind;
