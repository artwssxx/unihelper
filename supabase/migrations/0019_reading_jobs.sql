-- Фоновое пополнение пула IELTS Reading: один шаг генерации за вызов (текст или вопросы с проверкой).
create table if not exists public.mock_reading_jobs (
  id text primary key default 'main',
  drafts jsonb not null default '[]'::jsonb,
  pending jsonb,
  locked_until timestamptz,
  steps int not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table public.mock_reading_jobs enable row level security;
insert into public.mock_reading_jobs (id) values ('main') on conflict (id) do nothing;
