-- История переписки с Юни в личке Telegram-бота: последние сообщения (вопрос + ответ, обрезанные), чтобы бот понимал
-- уточнения («а в Корее?»). Тексты — личные данные ученика: только service role (сервер бота), не в аналитику,
-- не родителям, не в админку. Хранится не дольше суток (очистка — tg_ai_history_cleanup и проверка при чтении),
-- /new или кнопка «Новый разговор» удаляют сразу; удаление аккаунта удаляет историю (on delete cascade).
create table if not exists public.tg_ai_history (
  telegram_id bigint primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array' and pg_column_size(messages) <= 32000),
  updated_at timestamptz not null default now()
);
create index if not exists tg_ai_history_updated_idx on public.tg_ai_history (updated_at);
create index if not exists tg_ai_history_user_idx on public.tg_ai_history (user_id);

alter table public.tg_ai_history enable row level security;
revoke all on public.tg_ai_history from anon, authenticated;
grant select, insert, update, delete on public.tg_ai_history to service_role;

-- Удалить историю старше суток. Вызывает сервер бота (не чаще раза в час на инстанс).
create or replace function public.tg_ai_history_cleanup()
returns integer
language sql
security definer
set search_path = public
as $$
  with gone as (delete from public.tg_ai_history where updated_at < now() - interval '1 day' returning 1)
  select count(*)::integer from gone;
$$;
revoke all on function public.tg_ai_history_cleanup() from public, anon, authenticated;
grant execute on function public.tg_ai_history_cleanup() to service_role;
