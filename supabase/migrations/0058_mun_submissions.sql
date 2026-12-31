-- uniMUNs: заявки «Добавить свой MUN» с сайта (организатор или участник сообщает о MUN). Команда смотрит в админке.
create table if not exists public.mun_submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid,
  who text not null default 'organizer',
  name text not null,
  dates text not null default '',
  city text not null default '',
  venue text not null default '',
  price text not null default '',
  deadline text not null default '',
  link text not null default '',
  committees text not null default '',
  contact_name text not null default '',
  contact text not null,
  message text not null default '',
  status text not null default 'new'
);
create index if not exists mun_submissions_created on public.mun_submissions (created_at desc);
alter table public.mun_submissions enable row level security;
