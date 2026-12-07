-- Бот в группах и каналах: настройки, актив и рейтинг (с защитой от спама), капча новичков, приглашения по личным
-- ссылкам, розыгрыши, рассылки из админки бота. Всё — только service role (RLS без политик).

-- Черновики бота: у одного человека может быть несколько мастеров (ивент, розыгрыш, ввод в админке).
alter table public.bot_drafts drop constraint if exists bot_drafts_pkey;
alter table public.bot_drafts add primary key (telegram_id, kind);

create table if not exists public.tg_groups (
  chat_id bigint primary key,
  type text not null,
  title text,
  username text,
  bot_status text,
  -- Бот — админ с нужными правами: удалять сообщения, ограничивать, приглашать по ссылкам.
  can_delete boolean not null default false,
  can_restrict boolean not null default false,
  can_invite boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  added_by bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tg_group_members (
  chat_id bigint not null references public.tg_groups(chat_id) on delete cascade,
  user_id bigint not null,
  username text,
  first_name text,
  points int not null default 0,
  messages int not null default 0,
  last_msg_at timestamptz,
  last_point_at timestamptz,
  -- Последние сообщения для защиты от спама: [{ "t": мс, "h": хеш текста }].
  recent jsonb not null default '[]'::jsonb,
  warnings int not null default 0,
  muted_until timestamptz,
  joined_at timestamptz,
  left_at timestamptz,
  invited_by bigint,
  captcha_until timestamptz,
  captcha_msg bigint,
  updated_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index if not exists tg_group_members_points on public.tg_group_members (chat_id, points desc);
create index if not exists tg_group_members_captcha on public.tg_group_members (captcha_until) where captcha_until is not null;

create table if not exists public.tg_activity_days (
  chat_id bigint not null,
  user_id bigint not null,
  day date not null,
  points int not null default 0,
  messages int not null default 0,
  primary key (chat_id, user_id, day)
);
create index if not exists tg_activity_days_chat_day on public.tg_activity_days (chat_id, day);

-- Личные ссылки-приглашения (createChatInviteLink): по ним засчитываются приглашённые.
create table if not exists public.tg_invite_links (
  link text primary key,
  chat_id bigint not null,
  user_id bigint not null,
  giveaway_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists tg_invite_links_owner on public.tg_invite_links (chat_id, user_id);

-- Приглашённые: человек засчитывается один раз на чат; ушёл — не считается.
create table if not exists public.tg_referrals (
  chat_id bigint not null,
  invited bigint not null,
  inviter bigint not null,
  link text,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (chat_id, invited)
);
create index if not exists tg_referrals_inviter on public.tg_referrals (chat_id, inviter);

create table if not exists public.tg_giveaways (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null,
  title text not null,
  prize text not null,
  description text,
  image text,
  -- random — среди нажавших «Участвовать»; activity — по активу в чате; referral — по приглашённым.
  mode text not null check (mode in ('random', 'activity', 'referral')),
  -- weighted — шанс пропорционален очкам; top — побеждают первые в рейтинге.
  pick text not null default 'weighted' check (pick in ('weighted', 'top')),
  winners int not null default 1 check (winners between 1 and 50),
  min_score int not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'finished', 'cancelled')),
  message_id bigint,
  created_by bigint,
  results jsonb,
  created_at timestamptz not null default now()
);
create index if not exists tg_giveaways_due on public.tg_giveaways (ends_at) where status = 'active';

create table if not exists public.tg_giveaway_entries (
  giveaway_id uuid not null references public.tg_giveaways(id) on delete cascade,
  user_id bigint not null,
  username text,
  first_name text,
  joined_at timestamptz not null default now(),
  primary key (giveaway_id, user_id)
);

create table if not exists public.tg_broadcasts (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  segment text not null,
  created_by bigint,
  total int not null default 0,
  sent int not null default 0,
  failed int not null default 0,
  cursor bigint not null default 0,
  status text not null default 'sending' check (status in ('sending', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Атомарно: очки и сообщения за день.
create or replace function public.tg_activity_add(p_chat bigint, p_user bigint, p_day date, p_points int)
returns void language sql as $$
  insert into public.tg_activity_days (chat_id, user_id, day, points, messages) values (p_chat, p_user, p_day, p_points, 1)
  on conflict (chat_id, user_id, day) do update
    set points = public.tg_activity_days.points + excluded.points, messages = public.tg_activity_days.messages + 1;
$$;

-- Рейтинг актива за период (с p_from по p_to включительно; null — за всё время).
create or replace function public.tg_activity_rating(p_chat bigint, p_from date, p_to date, p_limit int)
returns json language sql stable as $$
  select coalesce(json_agg(r), '[]'::json) from (
    select a.user_id, sum(a.points)::int as points, sum(a.messages)::int as messages
    from public.tg_activity_days a
    where a.chat_id = p_chat and (p_from is null or a.day >= p_from) and (p_to is null or a.day <= p_to)
    group by a.user_id having sum(a.points) > 0
    order by sum(a.points) desc, min(a.user_id)
    limit p_limit
  ) r;
$$;

-- Рейтинг приглашений за период: только те, кто ещё в чате.
create or replace function public.tg_referral_rating(p_chat bigint, p_from timestamptz, p_to timestamptz, p_limit int)
returns json language sql stable as $$
  select coalesce(json_agg(r), '[]'::json) from (
    select inviter as user_id, count(*)::int as invited
    from public.tg_referrals
    where chat_id = p_chat and left_at is null and (p_from is null or joined_at >= p_from) and (p_to is null or joined_at <= p_to)
    group by inviter
    order by count(*) desc, min(joined_at)
    limit p_limit
  ) r;
$$;

alter table public.tg_groups enable row level security;
alter table public.tg_group_members enable row level security;
alter table public.tg_activity_days enable row level security;
alter table public.tg_invite_links enable row level security;
alter table public.tg_referrals enable row level security;
alter table public.tg_giveaways enable row level security;
alter table public.tg_giveaway_entries enable row level security;
alter table public.tg_broadcasts enable row level security;
revoke all on public.tg_groups, public.tg_group_members, public.tg_activity_days, public.tg_invite_links, public.tg_referrals,
  public.tg_giveaways, public.tg_giveaway_entries, public.tg_broadcasts from anon, authenticated;
grant select, insert, update, delete on public.tg_groups, public.tg_group_members, public.tg_activity_days, public.tg_invite_links,
  public.tg_referrals, public.tg_giveaways, public.tg_giveaway_entries, public.tg_broadcasts to service_role;
revoke all on function public.tg_activity_add(bigint, bigint, date, int) from public, anon, authenticated;
revoke all on function public.tg_activity_rating(bigint, date, date, int) from public, anon, authenticated;
revoke all on function public.tg_referral_rating(bigint, timestamptz, timestamptz, int) from public, anon, authenticated;
grant execute on function public.tg_activity_add(bigint, bigint, date, int) to service_role;
grant execute on function public.tg_activity_rating(bigint, date, date, int) to service_role;
grant execute on function public.tg_referral_rating(bigint, timestamptz, timestamptz, int) to service_role;
