-- Заявки на бета-тест приложения из Telegram-бота (ссылка t.me/<бот>?start=beta).
-- Ученик заполняет ФИО, готовность тестировать и мотивацию, подтверждает заявку аккаунтом UniHelper
-- (user_state.telegram_id), заявка уходит команде бота (bot_staff), решение приходит ему в личку. Только service role.
create table if not exists public.beta_applications (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null,
  username text,
  full_name text check (full_name is null or char_length(full_name) between 3 and 80),
  ready boolean,
  reason text check (reason is null or char_length(reason) <= 1000),
  step text not null default 'name' check (step in ('name', 'ready', 'reason', 'account', 'done')),
  status text not null default 'draft' check (status in ('draft', 'declined', 'awaiting_account', 'submitted', 'accepted', 'rejected')),
  user_id uuid references auth.users (id) on delete set null,
  staff_messages jsonb not null default '[]'::jsonb,
  decided_by bigint,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz
);

-- Одна живая заявка на человека; после отказа или «не смогу» можно подать снова.
create unique index if not exists beta_applications_one_active
  on public.beta_applications (telegram_id)
  where status in ('draft', 'awaiting_account', 'submitted', 'accepted');
create index if not exists beta_applications_status on public.beta_applications (status, submitted_at desc);

alter table public.beta_applications enable row level security;
