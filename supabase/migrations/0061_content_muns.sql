-- uniMUNs в админке: MUNы и база чеиров (munPeople) хранятся правками в content_items.
-- Раньше в ограничении не было 'muns' — сохранение MUN из админки падало.
alter table public.content_items drop constraint if exists content_items_kind_check;
alter table public.content_items add constraint content_items_kind_check check (kind in ('programs', 'events', 'lessons', 'posts', 'team', 'muns', 'munPeople'));
