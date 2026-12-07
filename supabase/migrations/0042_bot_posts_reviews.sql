-- 1. Бот сам больше не даёт предупреждений (только админы): tg_member_score с p_warnings = null оставляет их как есть,
--    чтобы параллельный /warn админа не затирался.
create or replace function public.tg_member_score(p_chat bigint, p_user bigint, p_points int, p_warnings int, p_muted_until timestamptz)
returns void language sql as $$
  update public.tg_group_members set
    points = points + p_points,
    last_point_at = case when p_points > 0 then now() else last_point_at end,
    warnings = coalesce(p_warnings, warnings),
    muted_until = coalesce(p_muted_until, muted_until),
    updated_at = now()
  where chat_id = p_chat and user_id = p_user;
$$;

-- 2. На проверку админам теперь идут и повторы длинного текста (reason = repeat), не только ссылки новичков.
alter table public.tg_link_reviews add column if not exists reason text not null default 'link' check (reason in ('link', 'repeat'));
drop function if exists public.tg_link_review_add(bigint, bigint, bigint, text, text, text);
create or replace function public.tg_link_review_add(p_chat bigint, p_user bigint, p_msg bigint, p_first text, p_username text, p_text text, p_reason text default 'link')
returns json language plpgsql as $$
declare
  rid bigint;
begin
  perform pg_advisory_xact_lock(hashtext('tg_link_review:' || p_chat || ':' || p_user));
  if exists (select 1 from public.tg_link_reviews where chat_id = p_chat and user_id = p_user and status = 'ok') then
    return json_build_object('trusted', true);
  end if;
  update public.tg_link_reviews set message_ids = array_append(message_ids, p_msg)
  where chat_id = p_chat and user_id = p_user and status = 'pending'
  returning id into rid;
  if rid is not null then
    return json_build_object('id', rid, 'created', false);
  end if;
  insert into public.tg_link_reviews (chat_id, user_id, first_name, username, text, message_ids, reason)
  values (p_chat, p_user, p_first, p_username, left(p_text, 2000), array[p_msg], case when p_reason = 'repeat' then 'repeat' else 'link' end)
  returning id into rid;
  return json_build_object('id', rid, 'created', true);
end;
$$;
revoke all on function public.tg_link_review_add(bigint, bigint, bigint, text, text, text, text) from public, anon, authenticated;
grant execute on function public.tg_link_review_add(bigint, bigint, bigint, text, text, text, text) to service_role;

-- 3. Сообщения по расписанию в чатах и каналах (lib/server/tgPosts.ts): текст или фото с подписью (разметка — entities
--    из сообщения админа), раз в every_min минут (0 — только по кнопке «Отправить сейчас»). В группе — только если с
--    прошлой отправки кто-то писал (бот не засыпает пустой чат). delete_prev — удалять прошлую копию.
create table if not exists public.tg_scheduled_posts (
  id bigserial primary key,
  chat_id bigint not null references public.tg_groups(chat_id) on delete cascade,
  text text,
  entities jsonb,
  photo text,
  every_min int not null default 0 check (every_min >= 0 and every_min <= 10080),
  enabled boolean not null default true,
  delete_prev boolean not null default true,
  anchor_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_msg_id bigint,
  sends int not null default 0,
  created_by bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tg_scheduled_posts_chat on public.tg_scheduled_posts (chat_id);
create index if not exists tg_scheduled_posts_due on public.tg_scheduled_posts (enabled, every_min);
alter table public.tg_scheduled_posts enable row level security;
