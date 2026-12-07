-- Восстановление: 2026-12-07 в базе не оказалось таблицы user_state (удалена вне миграций проекта, резервных копий нет).
-- 1) Та же структура, что после миграций 0004, 0009, 0011, 0014, 0015, 0032, 0035.
-- 2) Что можно вернуть из других таблиц: привязка Telegram и имя (метаданные входа в auth.users), Pro по подтверждённым
--    оплатам (pro_launch_payments.access_until). Остальное (анкета, моки, эссе…) браузеры учеников дозальют сами
--    при следующем заходе; анкету тем, у кого браузер пуст, — шагом 3 (см. ниже, помечена как запасная).
create table if not exists public.user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}',
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_source text,
  plan_expires_at timestamptz,
  display_name text,
  avatar_url text,
  telegram_id bigint unique,
  telegram_username text,
  updated_at timestamptz not null default now(),
  tg_notify boolean not null default true,
  tg_linked_at timestamptz,
  tg_last_digest_at timestamptz,
  streak_days int not null default 0,
  streak_last date,
  ref_code text unique,
  referred_by uuid references auth.users(id) on delete set null,
  coin_progress jsonb not null default '{}'::jsonb,
  parent_code text unique,
  tg_diary_remind boolean not null default false,
  tg_diary_reminded_on date
);
alter table public.user_state drop constraint if exists user_state_plan_source_check;
alter table public.user_state add constraint user_state_plan_source_check check (plan_source in ('test', 'paid', 'coins', 'admin'));
create index if not exists user_state_tg_idx on public.user_state(telegram_id) where telegram_id is not null;
create index if not exists user_state_diary_remind on public.user_state (tg_diary_remind) where tg_diary_remind;
alter table public.user_state enable row level security;
drop policy if exists "own state" on public.user_state;
create policy "own state" on public.user_state for select using (auth.uid() = user_id);

-- Аккаунты: имя, аватар и привязка Telegram из метаданных входа (один Telegram — одному аккаунту: последний вход).
insert into public.user_state (user_id, display_name, avatar_url, telegram_id, telegram_username, tg_linked_at)
select u.id,
  nullif(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'), ''),
  nullif(u.raw_user_meta_data->>'avatar_url', ''),
  case when t.rn = 1 then t.tg end,
  case when t.rn = 1 then nullif(u.raw_user_meta_data->>'telegram_username', '') end,
  case when t.rn = 1 and t.tg is not null then now() end
from auth.users u
left join (
  select id, (raw_user_meta_data->>'telegram_id')::bigint as tg,
    row_number() over (partition by raw_user_meta_data->>'telegram_id' order by last_sign_in_at desc nulls last) as rn
  from auth.users where raw_user_meta_data->>'telegram_id' ~ '^[0-9]{3,15}$'
) t on t.id = u.id
on conflict (user_id) do nothing;

-- Pro по подтверждённым оплатам, срок которых не кончился.
update public.user_state s
set plan = 'pro', plan_source = 'paid', plan_expires_at = p.until
from (
  select user_id, max(access_until) as until from public.pro_launch_payments
  where status = 'approved' and user_id is not null and access_until > now() group by user_id
) p
where s.user_id = p.user_id;
