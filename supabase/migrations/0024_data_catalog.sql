-- Каталог данных о вузах, программах, сроках и стипендиях из внешних источников (мастер-промт «глобальная база»).
-- У каждой записи — источник, дата проверки, статус достоверности и статус допроверки в админке.
-- Пишет и читает только сервер (service role): RLS включён без политик.

create extension if not exists pg_trgm;

-- Реестр источников: лицензии, права, частота обновления, приоритет.
create table if not exists data_sources (
  id text primary key,
  name text not null,
  publisher text,
  url text,
  api_url text,
  geography text,
  degree_levels text[],
  data_categories text[],
  file_format text,
  update_frequency text,
  latest_release text,
  coverage text,
  license text,
  commercial_use text not null default 'unknown' check (commercial_use in ('yes', 'no', 'unknown')),
  redistribution text not null default 'unknown' check (redistribution in ('yes', 'no', 'unknown')),
  rag_use text not null default 'unknown' check (rag_use in ('yes', 'no', 'unknown')),
  training_use text not null default 'unknown' check (training_use in ('yes', 'no', 'unknown')),
  attribution text,
  auth text,
  rate_limits text,
  cost text,
  reliability text,
  limitations text,
  ingestion_method text,
  priority int,
  status text not null default 'candidate' check (status in ('active', 'candidate', 'blocked', 'paid', 'unavailable')),
  http_status int,
  verification_status text not null default 'verified' check (verification_status in ('verified', 'unverified', 'conflicting')),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  review_note text,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Версии загруженных данных (дамп, выгрузка API) и журнал запусков импорта.
create table if not exists source_releases (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references data_sources(id) on delete cascade,
  version text,
  released_at timestamptz,
  fetched_at timestamptz not null default now(),
  url text,
  checksum text,
  records int
);
create table if not exists ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references data_sources(id) on delete cascade,
  release_id uuid references source_releases(id) on delete set null,
  status text not null check (status in ('running', 'ok', 'partial', 'failed', 'dry_run')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  counters jsonb not null default '{}'::jsonb,
  error_summary text
);

-- Организации (вузы) с устойчивыми ID: ROR — основной, остальные — в institution_ids.
create table if not exists institutions (
  id uuid primary key default gen_random_uuid(),
  ror_id text unique,
  name text not null,
  country_code text,
  city text,
  website text,
  domains text[] not null default '{}',
  types text[] not null default '{}',
  status text not null default 'active',
  established int,
  parent_ror text,
  source_id text references data_sources(id),
  verification_status text not null default 'verified' check (verification_status in ('verified', 'unverified', 'conflicting')),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  review_note text,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists institutions_country on institutions (country_code);
create index if not exists institutions_name_trgm on institutions using gin (name gin_trgm_ops);
create index if not exists institutions_domains on institutions using gin (domains);

create table if not exists institution_aliases (
  institution_id uuid not null references institutions(id) on delete cascade,
  alias text not null,
  lang text,
  kind text not null default 'alias' check (kind in ('label', 'alias', 'acronym')),
  primary key (institution_id, alias)
);
create index if not exists institution_aliases_trgm on institution_aliases using gin (alias gin_trgm_ops);

create table if not exists institution_ids (
  institution_id uuid not null references institutions(id) on delete cascade,
  namespace text not null,
  value text not null,
  primary key (namespace, value)
);
create index if not exists institution_ids_inst on institution_ids (institution_id);

-- Программы из национальных баз (UK, Франция, Австралия и др.).
create table if not exists catalog_programs (
  id uuid primary key default gen_random_uuid(),
  external_key text not null unique,
  source_id text not null references data_sources(id),
  institution_id uuid references institutions(id) on delete set null,
  institution_name text,
  country_code text,
  city text,
  name text not null,
  degree_level text not null default 'other' check (degree_level in ('foundation', 'bachelor', 'master', 'phd', 'other')),
  field text,
  languages text[] not null default '{}',
  duration_months int,
  study_mode text,
  official_url text,
  tuition_min numeric,
  tuition_max numeric,
  currency text,
  tuition_note text,
  academic_year text,
  extra jsonb not null default '{}'::jsonb,
  verification_status text not null default 'verified' check (verification_status in ('verified', 'unverified', 'conflicting')),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  review_note text,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists catalog_programs_country on catalog_programs (country_code, degree_level);
create index if not exists catalog_programs_inst on catalog_programs (institution_id);
create index if not exists catalog_programs_name_trgm on catalog_programs using gin (name gin_trgm_ops);

-- Статистика приёма (США — College Scorecard; позже — CDS и национальные).
create table if not exists admission_statistics (
  institution_id uuid not null references institutions(id) on delete cascade,
  source_id text not null references data_sources(id),
  reporting_year text not null,
  applicant_category text not null default 'all',
  acceptance_rate numeric,
  sat_25 int, sat_75 int, act_25 int, act_75 int,
  enrolled int,
  extra jsonb not null default '{}'::jsonb,
  verification_status text not null default 'verified',
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (institution_id, source_id, reporting_year, applicant_category)
);

-- Стоимость: обучение, сборы, проживание, итог, net price — с годом, категорией и валютой.
create table if not exists catalog_costs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references institutions(id) on delete cascade,
  program_id uuid references catalog_programs(id) on delete cascade,
  source_id text not null references data_sources(id),
  academic_year text,
  applicant_category text not null default 'all',
  cost_type text not null check (cost_type in ('tuition', 'fees', 'application_fee', 'living', 'total', 'net_price')),
  amount_min numeric,
  amount_max numeric,
  currency text,
  period text not null default 'year',
  note text,
  verified_at timestamptz,
  unique nulls not distinct (institution_id, program_id, source_id, academic_year, applicant_category, cost_type)
);

-- Стипендии и гранты: критерии, покрытие, процедура; суммы — только из источника.
create table if not exists scholarships (
  id text primary key,
  provider text not null,
  name text not null,
  host_country text,
  degree_levels text[] not null default '{}',
  official_url text not null,
  apply_url text,
  summary text,
  eligible_nationalities text,
  uz_eligible text not null default 'unknown' check (uz_eligible in ('yes', 'no', 'unknown')),
  tuition_coverage text not null default 'unknown' check (tuition_coverage in ('full', 'partial', 'none', 'unknown')),
  living_coverage text not null default 'unknown' check (living_coverage in ('full', 'partial', 'none', 'unknown')),
  travel_coverage text not null default 'unknown' check (travel_coverage in ('full', 'partial', 'none', 'unknown')),
  amount_text text,
  renewal text,
  application_process text,
  requirements text,
  source_id text references data_sources(id),
  verification_status text not null default 'verified' check (verification_status in ('verified', 'unverified', 'conflicting')),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  review_note text,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Сроки: привязаны к сущности, циклу, типу и категории; точность даты и статус (подтверждено / ориентировочно / прошлый год / rolling).
create table if not exists catalog_deadlines (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('scholarship', 'program', 'institution', 'system')),
  entity_id text not null,
  cycle text,
  deadline_type text not null,
  opens_at date,
  closes_at date,
  date_precision text not null default 'day' check (date_precision in ('day', 'month', 'season', 'unknown')),
  status text not null default 'confirmed' check (status in ('confirmed', 'estimated', 'historical', 'rolling', 'unknown')),
  applicant_category text not null default 'international',
  note text,
  source_url text,
  verification_status text not null default 'verified',
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'flagged')),
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists catalog_deadlines_entity on catalog_deadlines (entity_type, entity_id);

-- Происхождение важных полей: URL, дата, значение и цитата (если можно хранить).
create table if not exists field_evidence (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  field text not null,
  source_id text references data_sources(id),
  source_url text,
  value text,
  excerpt text,
  published_at timestamptz,
  verified_at timestamptz not null default now(),
  release_id uuid references source_releases(id) on delete set null,
  verification_status text not null default 'verified'
);
create index if not exists field_evidence_entity on field_evidence (entity_type, entity_id);

alter table data_sources enable row level security;
alter table source_releases enable row level security;
alter table ingestion_runs enable row level security;
alter table institutions enable row level security;
alter table institution_aliases enable row level security;
alter table institution_ids enable row level security;
alter table catalog_programs enable row level security;
alter table admission_statistics enable row level security;
alter table catalog_costs enable row level security;
alter table scholarships enable row level security;
alter table catalog_deadlines enable row level security;
alter table field_evidence enable row level security;
