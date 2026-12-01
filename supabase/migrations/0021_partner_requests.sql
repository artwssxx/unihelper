-- Заявки от школ, вузов и организаторов (форма «Написать нам» на /demo#partners). Только service role.
create table if not exists partner_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('school', 'university', 'organizer', 'other')),
  org text not null,
  name text not null,
  contact text not null,
  message text not null default '',
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);
alter table partner_requests enable row level security;
create index if not exists partner_requests_created on partner_requests (created_at desc);
