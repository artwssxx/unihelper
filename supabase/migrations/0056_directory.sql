-- Список всех участников («Все» в комьюнити): по умолчанию в нём каждый ученик с анкетой, кто не скрылся сам
-- (user_state.directory_hidden). Не показываем: родителей (role = parent), аккаунты без анкеты или имени, карточки,
-- скрытые модератором, и людей, заблокированных в любую сторону. Контактов нет: имя, класс, город, направление и аватар.
-- Имя: своя карточка комьюнити (display_name) — как есть; иначе из анкеты — «Имя Ф.» (фамилия только первой буквой).
alter table public.user_state add column if not exists directory_hidden boolean not null default false;

create or replace function public.community_directory(p_viewer uuid, p_q text, p_grade int, p_limit int, p_offset int)
returns table (user_id uuid, name text, grade int, city text, major text, avatar text, avatar_url text, avatar_upload text, has_card boolean, total bigint)
language sql stable security definer set search_path = public as $$
  with base as (
    select s.user_id,
      coalesce(
        nullif(trim(cp.display_name), ''),
        nullif(trim(
          split_part(trim(s.data->'contact'->>'fullName'), ' ', 1) ||
          case when split_part(trim(s.data->'contact'->>'fullName'), ' ', 2) <> ''
            then ' ' || upper(left(split_part(trim(s.data->'contact'->>'fullName'), ' ', 2), 1)) || '.' else '' end
        ), '')
      ) as name,
      case when (s.data->'profile'->>'grade') ~ '^[0-9]{1,2}$' then (s.data->'profile'->>'grade')::int end as grade,
      nullif(left(trim(s.data->'profile'->>'city'), 60), '') as city,
      nullif(left(trim(s.data->'profile'->>'major'), 40), '') as major,
      s.avatar, s.avatar_url, s.avatar_upload,
      cp.user_id is not null as has_card,
      coalesce(cp.updated_at, s.updated_at) as seen_at
    from public.user_state s
    left join public.community_profiles cp on cp.user_id = s.user_id
    where s.directory_hidden = false
      and s.user_id <> p_viewer
      and s.data ? 'profile'
      and coalesce(s.data->>'role', '') <> 'parent'
      and coalesce(cp.hidden_by_admin, false) = false
      and not exists (
        select 1 from public.community_blocks b
        where (b.blocker_id = p_viewer and b.blocked_id = s.user_id) or (b.blocker_id = s.user_id and b.blocked_id = p_viewer)
      )
  ), found as (
    select * from base
    where name is not null and char_length(name) >= 2
      and (p_grade is null or grade = p_grade)
      and (coalesce(p_q, '') = '' or name ilike '%' || p_q || '%' or city ilike '%' || p_q || '%')
  )
  select f.user_id, f.name, f.grade, f.city, f.major, f.avatar, f.avatar_url, f.avatar_upload, f.has_card, count(*) over () as total
  from found f
  order by f.seen_at desc nulls last, f.user_id
  limit greatest(1, least(p_limit, 60)) offset greatest(0, p_offset);
$$;
revoke all on function public.community_directory(uuid, text, int, int, int) from public, anon, authenticated;
grant execute on function public.community_directory(uuid, text, int, int, int) to service_role;
