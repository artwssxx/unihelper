-- Учёт сообщения атомарно: параллельные сообщения одного человека (флуд) видят друг друга.
-- tg_member_hit — добавить сообщение в «последние» (окно 2 минуты, до 12) и вернуть состояние ДО него.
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
        where (e->>'t')::bigint > p_t - 120000
        order by (e->>'t')::bigint desc limit 12
      ) x
    ),
    messages = r.messages + 1, last_msg_at = now(), username = coalesce(p_username, r.username), first_name = coalesce(p_first, r.first_name), updated_at = now()
  where chat_id = p_chat and user_id = p_user;
  return json_build_object('recent', prev, 'points', r.points, 'messages', r.messages, 'last_point_at', r.last_point_at, 'warnings', r.warnings, 'joined_at', r.joined_at);
end;
$$;

-- Итог по сообщению: очки прибавляются (а не перезаписываются), предупреждения и мут — как решил код.
create or replace function public.tg_member_score(p_chat bigint, p_user bigint, p_points int, p_warnings int, p_muted_until timestamptz)
returns void language sql as $$
  update public.tg_group_members set
    points = points + p_points,
    last_point_at = case when p_points > 0 then now() else last_point_at end,
    warnings = p_warnings,
    muted_until = coalesce(p_muted_until, muted_until),
    updated_at = now()
  where chat_id = p_chat and user_id = p_user;
$$;

revoke all on function public.tg_member_hit(bigint, bigint, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.tg_member_score(bigint, bigint, int, int, timestamptz) from public, anon, authenticated;
grant execute on function public.tg_member_hit(bigint, bigint, bigint, text, text, text) to service_role;
grant execute on function public.tg_member_score(bigint, bigint, int, int, timestamptz) to service_role;
