-- Факты каталога из источников-кандидатов (аудит docs/data-sources): одно значение — одна строка со ссылкой на источник.
-- Вуз, программа или страна; поле — машинное имя (students_total, tuition_avg, recognized_by, …), значение — jsonb.
-- Admission и Funding не смешиваем: каждое поле отдельно. Повторный импорт обновляет значение, статус допроверки не трогает.

create table if not exists catalog_facts (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('institution', 'program', 'country')),
  entity_id text not null,
  source_id text not null references data_sources(id),
  field text not null,
  value jsonb not null,
  unit text,
  as_of text,
  source_url text,
  excerpt text,
  note text,
  verification_status text not null default 'verified' check (verification_status in ('verified', 'unverified', 'conflicting')),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  review_note text,
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_id, source_id, field)
);
create index if not exists catalog_facts_entity on catalog_facts (entity_type, entity_id);
create index if not exists catalog_facts_source on catalog_facts (source_id, review_status);

alter table catalog_facts enable row level security;
revoke all on catalog_facts from anon, authenticated;
grant select, insert, update, delete on catalog_facts to service_role;
