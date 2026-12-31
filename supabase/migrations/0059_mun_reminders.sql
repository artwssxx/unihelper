-- uniMUNs: напоминания в боте о дедлайне регистрации и о начале MUN (кнопки в карточке MUN в боте).
-- kind: deadline — дедлайн регистрации (за 3 дня, за день; в день дедлайна — если за день не приходило), start — начало
-- (за 3 дня и за день). sent — какие напоминания уже ушли: ключ «этап:дата» (d3, d1, d0, s3, s1; «~этап» — этап
-- пропущен, человек подписался уже внутри него). Дата в ключе: у MUN сменилась дата — напоминания считаются заново.
-- Только service role (RLS без политик).
create table if not exists public.mun_reminders (
  telegram_id bigint not null,
  mun_id text not null,
  kind text not null check (kind in ('deadline', 'start')),
  sent text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (telegram_id, mun_id, kind)
);
create index if not exists mun_reminders_mun on public.mun_reminders (mun_id);

alter table public.mun_reminders enable row level security;
revoke all on public.mun_reminders from anon, authenticated;
grant select, insert, update, delete on public.mun_reminders to service_role;

-- Захват напоминания перед отправкой: дописывает ключ, только если его ещё нет — параллельные тики бота не пошлют
-- одно напоминание дважды (второй UPDATE после блокировки строки перепроверяет условие и ничего не меняет).
-- Ключи прежних дат убирает. true — захвачено, можно слать.
create or replace function public.mun_reminder_claim(p_telegram bigint, p_mun text, p_kind text, p_key text, p_date text)
returns boolean language sql as $$
  with u as (
    update public.mun_reminders
       set sent = array_append(array(select x from unnest(sent) as x where x like ('%:' || p_date)), p_key)
     where telegram_id = p_telegram and mun_id = p_mun and kind = p_kind and not (p_key = any(sent))
    returning 1
  )
  select exists (select 1 from u);
$$;
revoke all on function public.mun_reminder_claim(bigint, text, text, text, text) from public, anon, authenticated;
grant execute on function public.mun_reminder_claim(bigint, text, text, text, text) to service_role;
