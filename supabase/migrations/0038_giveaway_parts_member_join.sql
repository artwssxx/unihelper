-- 1. Розыгрыш с несколькими призами: у каждого приза своё условие (lib/telegram/giveaways.ts, GwPart).
--    parts — [{prize, mode, pick, winners, minScore}]; старые поля (prize, mode, pick, winners, min_score) — первый приз
--    и перечень призов. one_prize — один человек получает не больше одного приза.
alter table public.tg_giveaways add column if not exists parts jsonb;
alter table public.tg_giveaways add column if not exists one_prize boolean not null default true;

-- 2. Вступление в чат атомарно. Telegram присылает вступление дважды (сообщение о новом участнике и chat_member),
--    часто одновременно на разные инстансы: без блокировки оба считали вход новым и приветствие уходило дважды.
--    true — вход новый (приветствовать), false — тот же вход уже учтён за последние 2 минуты.
create or replace function public.tg_member_join(p_chat bigint, p_user bigint, p_username text, p_first text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  fresh boolean;
begin
  insert into public.tg_group_members (chat_id, user_id, username, first_name, recent, messages, joined_at, updated_at)
  values (p_chat, p_user, p_username, p_first, '[]'::jsonb, 0, now(), now())
  on conflict (chat_id, user_id) do nothing;
  if found then
    return true;
  end if;
  -- Строка уже есть: блокировка строки упорядочивает одновременные вступления; второе видит joined_at первого.
  update public.tg_group_members
  set username = coalesce(p_username, username),
      first_name = coalesce(p_first, first_name),
      joined_at = case when left_at is not null or joined_at is null or joined_at < now() - interval '2 minutes' then now() else joined_at end,
      left_at = null,
      updated_at = now()
  where chat_id = p_chat and user_id = p_user
  returning joined_at = now() into fresh;
  return coalesce(fresh, false);
end;
$$;

revoke all on function public.tg_member_join(bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.tg_member_join(bigint, bigint, text, text) to service_role;
