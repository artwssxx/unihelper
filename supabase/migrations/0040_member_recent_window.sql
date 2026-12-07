-- Повторы по-новому (lib/telegram/groups.ts, RULES): спам — только длинный текст, повторённый за 10 минут, поэтому
-- «последние сообщения» участника хранятся 10 минут (было 2) и до 20 штук (было 12). Остальное — как в 0037.
create or replace function public.tg_member_hit(p_chat bigint, p_user bigint, p_t bigint, p_h text, p_username text, p_first text)
returns json language plpgsql as $$
declare
  prev jsonb;
  r record;
begin
  insert into public.tg_group_members (chat_id, user_id, username, first_name, recent, messages, last_msg_at, updated_at)
  values (p_chat, p_user, p_username, p_first, '[]'::jsonb, 0, now(), now())
  on conflict (chat_id, user_id) do nothing;
  select * into r from public.tg_group_members where chat_id = p_chat and user_id = p_user for update;
  prev := coalesce(r.recent, '[]'::jsonb);
  update public.tg_group_members set
    recent = (
      select coalesce(jsonb_agg(e order by (e->>'t')::bigint), '[]'::jsonb) from (
        select e from jsonb_array_elements(prev || jsonb_build_array(jsonb_build_object('t', p_t, 'h', p_h))) e
        where (e->>'t')::bigint > p_t - 600000
        order by (e->>'t')::bigint desc limit 20
      ) x
    ),
    messages = r.messages + 1, last_msg_at = now(), username = coalesce(p_username, r.username), first_name = coalesce(p_first, r.first_name), updated_at = now()
  where chat_id = p_chat and user_id = p_user;
  return json_build_object('recent', prev, 'points', r.points, 'messages', r.messages, 'last_point_at', r.last_point_at, 'warnings', r.warnings, 'joined_at', r.joined_at);
end;
$$;
