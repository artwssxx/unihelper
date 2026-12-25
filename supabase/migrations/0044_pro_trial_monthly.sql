-- Pro стал платным: 30 000 сум за месяц (перевод на карту с чеком, подтверждает команда), бесплатный «тест на 30 дней»
-- убран. Новым пользователям — пробный Pro на 3 дня один раз (lib/server/plan.ts, ensureTrial). Pro за UniCoins остаётся.

-- 1. Пробный период: источник тарифа trial и отметка, что пробный уже выдавался (второй раз не даём).
alter table public.user_state drop constraint if exists user_state_plan_source_check;
alter table public.user_state add constraint user_state_plan_source_check check (plan_source in ('test', 'paid', 'coins', 'admin', 'trial'));
alter table public.user_state add column if not exists trial_started_at timestamptz;

-- Выдать пробный Pro на p_days дней, если его ещё не было. Новая строка — сразу с пробным; существующая — только если
-- пробного не было и Pro сейчас не действует дольше пробного. Возвращает конец пробного или null (не выдан).
create or replace function public.grant_pro_trial(p_user uuid, p_days int)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  exp timestamptz := now() + make_interval(days => p_days);
  res timestamptz;
begin
  insert into public.user_state (user_id, plan, plan_expires_at, plan_source, trial_started_at)
  values (p_user, 'pro', exp, 'trial', now())
  on conflict (user_id) do update
    set plan = 'pro', plan_expires_at = exp, plan_source = 'trial', trial_started_at = now(), updated_at = now()
    where public.user_state.trial_started_at is null
      and not (public.user_state.plan = 'pro' and (public.user_state.plan_expires_at is null or public.user_state.plan_expires_at >= exp))
  returning plan_expires_at into res;
  -- Строка была, но пробный не выдали (уже был или есть Pro дольше) — всё равно отмечаем, что право использовано.
  if res is null then
    update public.user_state set trial_started_at = coalesce(trial_started_at, now()) where user_id = p_user;
  end if;
  return res;
end;
$$;
revoke all on function public.grant_pro_trial(uuid, int) from public, anon, authenticated;
grant execute on function public.grant_pro_trial(uuid, int) to service_role;

-- 2. Покупка: можно оплатить заранее, пока Pro ещё действует (продление); по-прежнему один чек на проверке за раз.
create or replace function public.submit_pro_launch_payment(buyer uuid, image_type text, image text, image_hash text)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(buyer::text, 0));
  insert into public.pro_launch_payments (user_id, receipt_type, receipt, receipt_hash)
    values (buyer, image_type, image, image_hash)
    on conflict do nothing;
  if not found then
    return 'duplicate';
  end if;
  return 'submitted';
end;
$$;

-- 3. Подтверждение: Pro на 1 месяц; если Pro ещё действует (оплаченный, пробный или за монеты) — месяц добавляется
--    к его концу, оставшиеся дни не сгорают.
create or replace function public.review_pro_launch_payment(payment_id uuid, approve boolean)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  buyer uuid;
  base timestamptz;
begin
  select user_id into buyer from public.pro_launch_payments where id = payment_id;
  if buyer is not null then
    perform pg_advisory_xact_lock(hashtextextended(buyer::text, 0));
  end if;
  select greatest(now(), coalesce(max(access_until), now())) into base
  from public.pro_launch_payments where user_id = buyer and status = 'approved' and access_until > now();
  select greatest(base, coalesce(max(plan_expires_at), base)) into base
  from public.user_state where user_id = buyer and plan = 'pro' and plan_expires_at > now();

  update public.pro_launch_payments
  set status = case when approve then 'approved' else 'rejected' end,
      reviewed_at = now(),
      access_until = case when approve then ((coalesce(base, now()) at time zone 'Asia/Tashkent') + interval '1 month') at time zone 'Asia/Tashkent' end
  where id = payment_id and status = 'pending' and (not approve or user_id is not null);
  return found;
end;
$$;
