-- Сертификаты курсов: выдаёт сервер после проверки прогресса; проверка по коду — публичная страница /cert/<код>.
-- Доступ только через service role (RLS без политик).
create table if not exists course_certificates (
  code text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  course_title text not null,
  name text not null,
  lessons int not null,
  issued_at timestamptz not null default now(),
  revoked boolean not null default false,
  unique (user_id, course_id)
);
alter table course_certificates enable row level security;
