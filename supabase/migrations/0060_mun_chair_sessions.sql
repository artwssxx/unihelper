-- Инструмент чеира uniMUNs (/muns/chair): заседание комитета Model UN — один JSON (тип ChairSession в lib/munChair.ts).
-- Код — короткий (6–8 знаков без похожих символов), по нему экран проектора читает заседание без входа.
-- Менять можно только с ключом редактирования: в базе — его sha256, сам ключ знают чеир и сочеир (ссылка-приглашение).
-- version растёт с каждым сохранением: сохранение со старой версией получает 409 и свежее состояние.
-- Доступ только через service role (lib/server/munChair.ts); заседания без изменений 60 дней удаляются.
create table if not exists public.mun_chair_sessions (
  code text primary key check (code ~ '^[A-HJ-KMNP-Z2-9]{6,8}$'),
  edit_hash text not null,
  data jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mun_chair_sessions_updated_idx on public.mun_chair_sessions (updated_at);

alter table public.mun_chair_sessions enable row level security;
