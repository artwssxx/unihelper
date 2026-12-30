-- Друзья в комьюнити, приглашения друзей на ивенты и аватар участника.
-- Как и остальные таблицы комьюнити: доступ только через серверные API (service role), RLS включён без политик.
-- Код (lib/server/friends.ts, app/api/friends/*, app/api/me/avatar) работает и до этой миграции: без таблиц
-- раздел «Друзья» пишет «скоро», аватар показывается буквами имени.

-- 1) Аватар: выбор ученика — id готового рисунка (lib/avatars.ts) или 'photo' (фото профиля Telegram/Google,
--    адрес — в уже существующей колонке avatar_url). null — буквы имени. Другие участники видят его через сервер.
alter table public.user_state add column if not exists avatar text;
alter table public.user_state drop constraint if exists user_state_avatar_check;
alter table public.user_state add constraint user_state_avatar_check check (avatar is null or avatar ~ '^[a-z0-9-]{2,24}$');

-- 2) Личный код ссылки «добавь меня в друзья» (/f/<код>, t.me/<бот>?start=fr_<код>) — у карточки участника.
--    Сменить код — старая ссылка перестаёт работать.
alter table public.community_profiles add column if not exists friend_code text;
alter table public.community_profiles drop constraint if exists community_profiles_friend_code_check;
alter table public.community_profiles add constraint community_profiles_friend_code_check check (friend_code is null or friend_code ~ '^[A-HJ-NP-Z2-9]{8}$');
create unique index if not exists community_profiles_friend_code_idx on public.community_profiles(friend_code) where friend_code is not null;

-- 3) Дружба: одна строка на пару (user_a < user_b), кто отправил заявку и статус.
--    pending — ждёт ответа, accepted — друзья, declined — отклонена (повтор от того же — через 30 дней),
--    cancelled — заявку отменили или дружбу удалили. Блокировка удаляет строку.
create table if not exists public.community_friends (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  via text not null default 'card' check (via in ('card', 'link')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Когда получатель последний раз получил уведомление о заявке: не чаще раза в сутки.
  notified_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by = user_a or requested_by = user_b)
);
create index if not exists community_friends_b_idx on public.community_friends(user_b);
create index if not exists community_friends_requested_idx on public.community_friends(requested_by, created_at desc);

-- 4) Приглашения друзей на ивенты: один раз на (кто, кого, ивент); не больше 20 в сутки (считает сервер).
create table if not exists public.community_event_invites (
  id bigint generated always as identity primary key,
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null check (event_id ~ '^[a-z0-9-]{2,40}$'),
  created_at timestamptz not null default now(),
  unique (from_id, to_id, event_id),
  check (from_id <> to_id)
);
create index if not exists community_event_invites_to_idx on public.community_event_invites(to_id, created_at desc);
create index if not exists community_event_invites_from_idx on public.community_event_invites(from_id, created_at desc);

alter table public.community_friends enable row level security;
alter table public.community_event_invites enable row level security;
