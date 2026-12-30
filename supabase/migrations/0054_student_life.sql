-- «Студенческая жизнь» вуза: часть, собранную ИИ (жильё, кампус и город, клубы, климат, безопасность, земляки,
-- подработка — без цифр), собираем один раз на вуз и язык и дальше отдаём всем из кеша (lib/server/studentLife.ts).
-- Ключ — как у uni_profiles: язык + страна + нормализованное название (uniKey). Отдельно от uni_profiles: их целиком
-- читает подбор из общей базы (lib/server/uniPool.ts). Данные — черновик ИИ (verified = false). Только service role.
create table if not exists public.uni_student_life (
  key text primary key,
  name text not null,
  country text not null,
  lang text not null default 'ru' check (lang in ('ru', 'uz', 'en')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 32000),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists uni_student_life_country_idx on public.uni_student_life (country);

alter table public.uni_student_life enable row level security;
revoke all on public.uni_student_life from anon, authenticated;
grant select, insert, update, delete on public.uni_student_life to service_role;
