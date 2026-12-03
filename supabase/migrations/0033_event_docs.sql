-- Документы организатора к форме заявки на ивент (оферта, регламент): PDF в публичном хранилище event-covers (папка docs/).
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
where id = 'event-covers';
