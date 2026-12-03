-- Полнота каталога по странам для админки (/admin/sources). Только для service role: анонимам и ученикам закрыто.

create or replace view catalog_coverage as
select
  coalesce(i.country_code, '??') as country_code,
  count(distinct i.id) as institutions,
  count(distinct i.id) filter (where i.review_status = 'approved') as approved,
  count(distinct i.id) filter (where i.review_status = 'flagged') as flagged,
  count(distinct i.id) filter (where i.ror_id is not null) as with_ror,
  count(distinct s.institution_id) as with_admissions,
  count(distinct p.institution_id) as with_programs
from institutions i
left join admission_statistics s on s.institution_id = i.id
left join catalog_programs p on p.institution_id = i.id
group by 1;

revoke all on catalog_coverage from anon, authenticated;
grant select on catalog_coverage to service_role;
