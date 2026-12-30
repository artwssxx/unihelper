-- Юни в группах: память об участниках и короткая история разговора в чате.
-- ai_note — заметка Юни об участнике (только то, что он сам рассказал Юни в этом чате; без контактов), до 300 знаков.
-- ai_turns — последние реплики разговора с Юни в чате (вопрос, ответ, id сообщений бота), до 8 и не старше 6 ч.
alter table public.tg_group_members add column if not exists ai_note text;
alter table public.tg_group_members add column if not exists ai_note_at timestamptz;
alter table public.tg_groups add column if not exists ai_turns jsonb not null default '[]'::jsonb;
