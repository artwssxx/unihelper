-- IELTS Listening: тесты с записью и полные моки (SAT и IELTS одной попыткой).
--
-- 1) mock_listening_tests — тесты, собранные scripts/listening/build.mts: 4 части (сценарий, говорящие, карта Part 2,
--    путь к записи в хранилище) и 40 вопросов с ответами. Читает только сервер (service role): RLS без политик —
--    ответы и текст записи на клиент до сдачи не уходят. status auto — у всех частей есть запись (draft — ещё нет).
-- 2) Хранилище listening — записи частей (MP3/WAV), публичное чтение: в самой записи ответов нет, ученик её и так слышит.
-- 3) mock_attempts.parent_id — полный мок (SAT: RW + Math, IELTS: Listening + Reading + Writing): у попыток секций
--    общий ID полного мока.

create table if not exists public.mock_listening_tests (
  id text primary key check (id ~ '^[a-z0-9]{6,16}$'),
  title text not null,
  parts jsonb not null,
  questions jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'auto', 'verified', 'rejected')),
  source text not null default 'ai' check (source in ('ai', 'code', 'human')),
  checks jsonb,
  duration_sec integer,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
alter table public.mock_listening_tests enable row level security;
create index if not exists mock_listening_tests_status_idx on public.mock_listening_tests(status, created_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listening', 'listening', true, 31457280, array['audio/mpeg', 'audio/wav', 'audio/x-wav'])
on conflict (id) do nothing;

alter table public.mock_attempts add column if not exists parent_id uuid;
create index if not exists mock_attempts_parent_idx on public.mock_attempts(parent_id) where parent_id is not null;
