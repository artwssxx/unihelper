-- Выборки программ по источнику (допроверка «по источнику», удаление устаревших строк при повторном импорте) — без полного прохода.
create index if not exists catalog_programs_source on catalog_programs (source_id);
