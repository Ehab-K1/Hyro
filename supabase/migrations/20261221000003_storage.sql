-- Private document storage. There are deliberately NO storage policies for
-- browser roles: every upload and download goes through the server, which checks
-- ownership in public.documents and hands out signed URLs that expire in 60 seconds.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760,
        array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 5242880, array['image/png','image/jpeg','text/plain'])
on conflict (id) do update set public = false;
