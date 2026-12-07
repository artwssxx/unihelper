-- Ссылки от новичков — на проверку админам чата (lib/server/tgGroups.ts, linkReview): бот не удаляет и не
-- предупреждает сам, а присылает админам карточку с кнопками «Оставить / Удалить / Удалить и предупредить /
-- Удалить и забанить». Одна открытая проверка на участника: новые ссылки дописываются в message_ids.
-- «Оставить» (status = ok) — ссылки этого участника в этом чате больше не проверяем.
create table if not exists public.tg_link_reviews (
  id bigserial primary key,
  chat_id bigint not null references public.tg_groups(chat_id) on delete cascade,
  user_id bigint not null,
  first_name text,
  username text,
  text text,
  message_ids bigint[] not null default '{}',
  -- Карточки у админов: [{chat_id, message_id}] — после решения у всех появляется «Решено: …».
  cards jsonb not null default '[]'::jsonb,
  card_text text,
  status text not null default 'pending' check (status in ('pending', 'ok', 'del', 'warn', 'ban')),
  decided_by bigint,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tg_link_reviews_member on public.tg_link_reviews (chat_id, user_id, status);
alter table public.tg_link_reviews enable row level security;

-- Добавить ссылку на проверку атомарно: доверенный (ok) → trusted; открытая проверка есть → дописать сообщение;
-- иначе — новая проверка (created = true, тогда сервер рассылает карточки).
create or replace function public.tg_link_review_add(p_chat bigint, p_user bigint, p_msg bigint, p_first text, p_username text, p_text text)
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
  insert into public.tg_link_reviews (chat_id, user_id, first_name, username, text, message_ids)
  values (p_chat, p_user, p_first, p_username, left(p_text, 2000), array[p_msg])
  returning id into rid;
  return json_build_object('id', rid, 'created', true);
end;
$$;

revoke all on function public.tg_link_review_add(bigint, bigint, bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.tg_link_review_add(bigint, bigint, bigint, text, text, text) to service_role;
