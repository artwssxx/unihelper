-- Своё фото в аватаре: загружает ученик, сервер обрезает до 320×320 WebP без метаданных (геолокация и прочее EXIF
-- не сохраняются) и пропускает только после проверки ИИ (участники — несовершеннолетние). Адрес — user_state.avatar_upload,
-- выбор — user_state.avatar = 'upload'. Файлы — публичное хранилище avatars/<user>/<случайное имя>.webp (имя не угадать,
-- прошлое фото удаляется при замене и при удалении аккаунта).
alter table public.user_state add column if not exists avatar_upload text
  check (avatar_upload is null or (length(avatar_upload) < 600 and avatar_upload like 'https://%'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp'])
on conflict (id) do nothing;
