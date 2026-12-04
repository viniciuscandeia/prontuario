-- Mexe em storage.objects (tabela viva): espera curta por lock.
set lock_timeout = '5s';

-- Bucket privado de fotos de aplicação. Caminho: {clinica_id}/{terapeuta_id}/{uuid}.jpg (sem nome de paciente).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('aplicacao-foto', 'aplicacao-foto', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy aplicacao_foto_select on storage.objects for select to authenticated
  using (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy aplicacao_foto_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy aplicacao_foto_update on storage.objects for update to authenticated
  using (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy aplicacao_foto_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
