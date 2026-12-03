-- «Все вузы мира»: сначала вузы с данными. По регистрируемому домену — насколько полно о вузе известно:
-- 2 — есть программы, официальная статистика приёма/стоимости или факты, видные в карточке (KEY_FACT_FIELDS в lib/uniFacts.ts);
-- 1 — только реестр (город, год основания); 0 — ничего.
-- Один вызов отдаёт JSON { "mit.edu": 2, … } — сервер держит его в памяти и сортирует справочник.

create or replace function directory_signals() returns json
language sql stable
as $$
  select coalesce(json_object_agg(b, t), '{}'::json)
  from (
    select b, max(t) as t
    from (
      select unnest(i.base_domains) as b,
        case
          when exists (select 1 from catalog_programs p where p.institution_id = i.id)
            or exists (select 1 from admission_statistics s where s.institution_id = i.id)
            or exists (select 1 from catalog_facts f where f.entity_type = 'institution' and f.entity_id = i.id::text
                       and f.field in ('tuition_intl', 'tuition_avg', 'contract_fee', 'passing_score_min', 'students_total', 'intl_share', 'employment_rate', 'recognized_by', 'qa_result')
                       and f.review_status <> 'flagged') then 2
          when i.city is not null or i.established is not null then 1
          else 0
        end as t
      from institutions i
    ) x
    group by b
  ) y;
$$;

revoke all on function directory_signals() from public, anon, authenticated;
grant execute on function directory_signals() to service_role;
