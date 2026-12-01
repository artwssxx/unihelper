-- Билеты на ивенты: запись ученика (билет из его браузера) и отметка присутствия организатором по QR в боте.
-- В портфолио попадают только ивенты со статусом attended. Доступ только через service role.
create table if not exists event_tickets (
  ticket uuid primary key,
  event_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'registered' check (status in ('registered', 'waitlist', 'cancelled', 'attended')),
  created_at timestamptz not null default now(),
  attended_at timestamptz,
  checked_by text,
  unique (event_id, user_id)
);
alter table event_tickets enable row level security;
create index if not exists event_tickets_user on event_tickets (user_id);
