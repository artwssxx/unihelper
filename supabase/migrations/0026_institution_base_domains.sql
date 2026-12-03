-- Регистрируемые домены вуза («english.uos.ac.kr» → «uos.ac.kr»): по ним список «Все вузы мира» находит запись
-- каталога, когда сайт в справочнике и в ROR отличается поддоменом. Считает триггер — импорт ничего не меняет.
-- Правило то же, что baseDomain() в lib/ingest/normalize.ts.

alter table institutions add column if not exists base_domains text[] not null default '{}';

create or replace function institutions_base_domains() returns trigger language plpgsql as $$
begin
  new.base_domains := coalesce((
    select array_agg(distinct b) from (
      select coalesce(
        substring(d from '([^.]+\.(?:ac|edu|co|gov|org|com|net|or|go|ne|re)\.[a-z]{2})$'),
        substring(d from '([^.]+\.[^.]+)$')
      ) as b
      from unnest(new.domains) as d
    ) s where b is not null
  ), '{}');
  return new;
end $$;

drop trigger if exists institutions_base_domains on institutions;
create trigger institutions_base_domains before insert or update of domains on institutions
  for each row execute function institutions_base_domains();

update institutions set domains = domains;

create index if not exists institutions_base_domains on institutions using gin (base_domains);
