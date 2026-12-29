-- Своя аналитика (Метрика в админке). Посещения страниц, время на странице и события продукта — от сайта,
-- мини-приложения Telegram и приложения для телефона. Без пользователя, IP, имён и текстов: путь — шаблон без query,
-- session_id — случайный на вкладку (сеанс), visitor_id — случайный и только с согласия на аналитику.
-- Пишет только сервер (/api/analytics/collect), читает админка через функции ниже (service role). Хранение — 400 дней.
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  kind text not null check (kind in ('page', 'event', 'leave', 'heartbeat')),
  name text not null default '' check (char_length(name) <= 48),
  path text not null default '/' check (char_length(path) between 1 and 160),
  session_id text not null check (session_id ~ '^[A-Za-z0-9_-]{8,40}$'),
  visitor_id text check (visitor_id ~ '^[A-Za-z0-9_-]{8,40}$'),
  referrer text not null default '' check (char_length(referrer) <= 100),
  utm_source text not null default '' check (char_length(utm_source) <= 60),
  utm_medium text not null default '' check (char_length(utm_medium) <= 60),
  utm_campaign text not null default '' check (char_length(utm_campaign) <= 60),
  device text not null default 'desktop' check (device in ('mobile', 'tablet', 'desktop')),
  platform text not null default 'web' check (platform in ('web', 'app', 'tg')),
  lang text not null default 'ru' check (lang in ('ru', 'uz', 'en')),
  theme text not null default '' check (theme in ('', 'light', 'dark')),
  duration_ms integer check (duration_ms between 0 and 1800000),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 800)
);
create index if not exists analytics_events_at_idx on public.analytics_events (occurred_at);
create index if not exists analytics_events_kind_at_idx on public.analytics_events (kind, occurred_at);
create index if not exists analytics_events_session_idx on public.analytics_events (session_id);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;
grant select, insert, delete on public.analytics_events to service_role;

-- Хранение: удаляем записи старше 400 дней порциями (сборщик зовёт изредка, это дёшево).
create or replace function public.analytics_cleanup()
returns integer
language sql
set search_path = ''
as $$
  with d as (
    delete from public.analytics_events
    where id in (select id from public.analytics_events where occurred_at < now() - interval '400 days' order by id limit 20000)
    returning 1
  )
  select count(*)::int from d;
$$;

-- Показатели за период [p_from, p_to): сайт и приложение (из analytics_events) и аккаунты (только количества).
-- security definer — чтобы считать новые аккаунты в auth.users; вызывать может только service role.
create or replace function public.analytics_kpis(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as (
    select session_id, visitor_id, kind, platform, duration_ms
    from public.analytics_events
    where occurred_at >= p_from and occurred_at < p_to
  ),
  s as (
    select session_id,
      count(*) filter (where kind = 'page') as pages,
      count(*) filter (where kind = 'event') as evs,
      coalesce(sum(duration_ms) filter (where kind in ('leave', 'heartbeat')), 0) as dur,
      max(platform) as platform
    from e group by session_id
  ),
  u as (select id from auth.users where created_at >= p_from and created_at < p_to),
  active as (
    select user_id from public.coin_ledger where created_at >= p_from and created_at < p_to and user_id is not null
    union
    -- Строки, восстановленные миграцией 0036 (data._restored), — не активность.
    select user_id from public.user_state where updated_at >= p_from and updated_at < p_to and not (data ? '_restored')
  )
  select jsonb_build_object(
    'visitors', (select count(distinct coalesce(visitor_id, 's:' || session_id)) from e where kind = 'page'),
    'known_visitors', (select count(distinct visitor_id) from e where kind = 'page'),
    'sessions', (select count(*) from s where pages > 0),
    'pageviews', (select coalesce(sum(pages), 0) from s),
    'duration_ms', (select coalesce(sum(dur), 0) from s where pages > 0),
    'bounces', (select count(*) from s where pages = 1 and evs = 0 and dur < 10000),
    'events', (select coalesce(sum(evs), 0) from s),
    'platforms', (select coalesce(jsonb_object_agg(platform, n), '{}'::jsonb) from (select platform, count(*) as n from s where pages > 0 group by platform) x),
    'new_users', (select count(*) from u),
    'questionnaires', (select count(*) from u join public.user_state us on us.user_id = u.id where jsonb_typeof(us.data -> 'profile') = 'object'),
    'active_accounts', (select count(*) from active),
    'trials', (select count(*) from public.user_state where trial_started_at >= p_from and trial_started_at < p_to),
    'payments', (select count(*) from public.pro_launch_payments where created_at >= p_from and created_at < p_to),
    'payments_approved', (select count(*) from public.pro_launch_payments where status = 'approved' and reviewed_at >= p_from and reviewed_at < p_to),
    'tickets', (select count(*) from public.event_tickets where created_at >= p_from and created_at < p_to),
    'applications', (select count(*) from public.event_applications where created_at >= p_from and created_at < p_to),
    'mock_attempts', (select count(*) from public.mock_attempts where started_at >= p_from and started_at < p_to),
    'app_errors', (select count(*) from public.app_errors where created_at >= p_from and created_at < p_to)
  );
$$;

-- Ряды по часам или дням (по местному времени p_tz): посетители, сеансы, просмотры, новые аккаунты, ошибки приложения.
create or replace function public.analytics_series(p_from timestamptz, p_to timestamptz, p_bucket text, p_tz text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with prm as (select case when p_bucket = 'hour' then 'hour' else 'day' end as b),
  e as (
    select to_char(date_trunc((select b from prm), occurred_at at time zone p_tz), 'YYYY-MM-DD"T"HH24') as b, session_id, visitor_id
    from public.analytics_events
    where kind = 'page' and occurred_at >= p_from and occurred_at < p_to
  ),
  w as (
    select b, count(distinct coalesce(visitor_id, 's:' || session_id)) as visitors, count(distinct session_id) as sessions, count(*) as pageviews
    from e group by b
  ),
  nu as (
    select to_char(date_trunc((select b from prm), created_at at time zone p_tz), 'YYYY-MM-DD"T"HH24') as b, count(*) as n
    from auth.users where created_at >= p_from and created_at < p_to group by 1
  ),
  er as (
    select to_char(date_trunc((select b from prm), created_at at time zone p_tz), 'YYYY-MM-DD"T"HH24') as b, count(*) as n
    from public.app_errors where created_at >= p_from and created_at < p_to group by 1
  ),
  k as (select b from w union select b from nu union select b from er)
  select coalesce(jsonb_agg(jsonb_build_object(
    'b', k.b,
    'visitors', coalesce(w.visitors, 0), 'sessions', coalesce(w.sessions, 0), 'pageviews', coalesce(w.pageviews, 0),
    'new_users', coalesce(nu.n, 0), 'errors', coalesce(er.n, 0)
  ) order by k.b), '[]'::jsonb)
  from k left join w on w.b = k.b left join nu on nu.b = k.b left join er on er.b = k.b;
$$;

-- Подробности за период: страницы, функции (p_features — [{key, prefix}], берётся самый длинный префикс), события,
-- источники, устройства, платформы, языки, темы, воронка, частые ошибки приложения, действующий Pro.
create or replace function public.analytics_report(p_from timestamptz, p_to timestamptz, p_features jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as (
    select id, kind, name, path, session_id, referrer, utm_source, utm_medium, utm_campaign, device, platform, lang, theme, duration_ms
    from public.analytics_events
    where occurred_at >= p_from and occurred_at < p_to
  ),
  sess as (
    select session_id,
      max(referrer) as ref, max(utm_source) as us, max(utm_medium) as um, max(utm_campaign) as uc,
      max(device) as device, max(platform) as platform, max(lang) as lang, max(theme) as theme,
      bool_or(kind = 'page' and path = '/') as landing, bool_or(kind = 'page' and path = '/quiz') as quiz
    from e group by session_id
    having count(*) filter (where kind = 'page') > 0
  ),
  pages as (
    select path,
      count(*) filter (where kind = 'page') as views,
      count(distinct session_id) filter (where kind = 'page') as sessions,
      coalesce(sum(duration_ms) filter (where kind in ('leave', 'heartbeat')), 0) as dur
    from e where kind <> 'event' group by path
    having count(*) filter (where kind = 'page') > 0
    order by views desc limit 30
  ),
  fmap as (select key, prefix from jsonb_to_recordset(coalesce(p_features, '[]'::jsonb)) as f(key text, prefix text)),
  fe as (
    select distinct on (e.id) e.id, e.kind, e.session_id, e.duration_ms, f.key
    from e join fmap f on e.path = f.prefix or (f.prefix <> '/' and left(e.path, length(f.prefix) + 1) = f.prefix || '/')
    where e.kind <> 'event'
    order by e.id, length(f.prefix) desc
  ),
  feats as (
    select key,
      count(*) filter (where kind = 'page') as views,
      count(distinct session_id) filter (where kind = 'page') as sessions,
      coalesce(sum(duration_ms) filter (where kind <> 'page'), 0) as dur
    from fe group by key
  ),
  u as (
    select us.data from auth.users au left join public.user_state us on us.user_id = au.id
    where au.created_at >= p_from and au.created_at < p_to
  ),
  uf as (
    select
      jsonb_typeof(data -> 'profile') = 'object' as has_profile,
      case when jsonb_typeof(data -> 'mocks') = 'array' then jsonb_array_length(data -> 'mocks') > 0 else false end as has_mock,
      case when jsonb_typeof(data -> 'myPrograms') = 'array' then jsonb_array_length(data -> 'myPrograms') > 0 else false end as has_program
    from u
  )
  select jsonb_build_object(
    'since', (select min(occurred_at) from public.analytics_events),
    'pages', (select coalesce(jsonb_agg(to_jsonb(p) order by p.views desc), '[]'::jsonb) from pages p),
    'features', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from feats f),
    'events', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc), '[]'::jsonb) from (
      select name, count(*) as n, count(distinct session_id) as sessions from e where kind = 'event' group by name order by n desc limit 40) x),
    'referrers', (select coalesce(jsonb_agg(jsonb_build_object('key', ref, 'n', n) order by n desc), '[]'::jsonb) from (
      select ref, count(*) as n from sess group by ref order by n desc limit 40) x),
    'utm', (select coalesce(jsonb_agg(jsonb_build_object('source', us, 'medium', um, 'campaign', uc, 'n', n) order by n desc), '[]'::jsonb) from (
      select us, um, uc, count(*) as n from sess where us <> '' or um <> '' or uc <> '' group by us, um, uc order by n desc limit 20) x),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('key', device, 'n', n)), '[]'::jsonb) from (select device, count(*) as n from sess group by device) x),
    'platforms', (select coalesce(jsonb_agg(jsonb_build_object('key', platform, 'n', n)), '[]'::jsonb) from (select platform, count(*) as n from sess group by platform) x),
    'langs', (select coalesce(jsonb_agg(jsonb_build_object('key', lang, 'n', n)), '[]'::jsonb) from (select lang, count(*) as n from sess group by lang) x),
    'themes', (select coalesce(jsonb_agg(jsonb_build_object('key', theme, 'n', n)), '[]'::jsonb) from (select theme, count(*) as n from sess group by theme) x),
    'funnel', jsonb_build_object(
      'landing', (select count(*) from sess where landing),
      'landing_quiz', (select count(*) from sess where landing and quiz),
      'signups', (select count(*) from uf),
      'profiles', (select count(*) from uf where has_profile),
      'activated', (select count(*) from uf where has_profile and (has_mock or has_program)),
      'first_mock', (select count(*) from uf where has_profile and has_mock),
      'first_program', (select count(*) from uf where has_profile and has_program)
    ),
    'errors_top', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc), '[]'::jsonb) from (
      select left(message, 200) as message, count(*) as n, count(*) filter (where fatal) as fatal, max(created_at) as last, max(app_version) as version
      from public.app_errors where created_at >= p_from and created_at < p_to
      group by left(message, 200) order by n desc limit 8) x),
    'pro_now', (select coalesce(jsonb_object_agg(src, n), '{}'::jsonb) from (
      select coalesce(plan_source, 'paid') as src, count(*) as n from public.user_state
      where plan = 'pro' and (plan_expires_at is null or plan_expires_at > now()) group by 1) x)
  );
$$;

-- Удержание по неделе регистрации (последние p_weeks недель по местному времени p_tz). Активность — любое начисление
-- UniCoins (ежедневный вход, задания, моки, уроки), запись на ивент или последнее сохранение данных аккаунта
-- (кроме строк, восстановленных миграцией 0036).
create or replace function public.analytics_retention(p_weeks int, p_tz text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with prm as (
    select (date_trunc('week', now() at time zone p_tz) - make_interval(weeks => greatest(1, least(p_weeks, 26)) - 1)) as start_local
  ),
  c as (
    select u.id, date_trunc('week', u.created_at at time zone p_tz) as wk
    from auth.users u, prm where u.created_at >= prm.start_local at time zone p_tz
  ),
  act as (
    select l.user_id, date_trunc('week', l.created_at at time zone p_tz) as wk from public.coin_ledger l, prm where l.created_at >= prm.start_local at time zone p_tz
    union
    select s.user_id, date_trunc('week', s.updated_at at time zone p_tz) from public.user_state s, prm where s.updated_at >= prm.start_local at time zone p_tz and not (s.data ? '_restored')
    union
    select t.user_id, date_trunc('week', t.created_at at time zone p_tz) from public.event_tickets t, prm where t.created_at >= prm.start_local at time zone p_tz
  )
  select jsonb_build_object(
    'cohorts', (select coalesce(jsonb_agg(jsonb_build_object('week', to_char(wk, 'YYYY-MM-DD'), 'size', n) order by wk), '[]'::jsonb)
      from (select wk, count(*) as n from c group by wk) x),
    'cells', (select coalesce(jsonb_agg(jsonb_build_object('week', to_char(cw, 'YYYY-MM-DD'), 'offset', off, 'users', n)), '[]'::jsonb)
      from (
        select c.wk as cw, ((a.wk::date - c.wk::date) / 7) as off, count(distinct c.id) as n
        from c join act a on a.user_id = c.id and a.wk >= c.wk
        group by c.wk, a.wk
      ) x)
  );
$$;

revoke all on function public.analytics_cleanup() from public, anon, authenticated;
revoke all on function public.analytics_kpis(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.analytics_series(timestamptz, timestamptz, text, text) from public, anon, authenticated;
revoke all on function public.analytics_report(timestamptz, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.analytics_retention(int, text) from public, anon, authenticated;
grant execute on function public.analytics_cleanup() to service_role;
grant execute on function public.analytics_kpis(timestamptz, timestamptz) to service_role;
grant execute on function public.analytics_series(timestamptz, timestamptz, text, text) to service_role;
grant execute on function public.analytics_report(timestamptz, timestamptz, jsonb) to service_role;
grant execute on function public.analytics_retention(int, text) to service_role;
