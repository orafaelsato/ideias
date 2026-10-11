-- Photos live in a private bucket, one folder per person. The sharp photo is
-- readable only after a match; the blurred one by whoever would see the card.

insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false)
on conflict (id) do nothing;

create policy fotos_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and storage.filename(name) in ('borrada.jpg', 'nitida.jpg')
              and public.is_active());

create policy fotos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'fotos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and storage.filename(name) in ('borrada.jpg', 'nitida.jpg')
              and public.is_active());

-- No is_active(): a suspended person can still delete their photos.
create policy fotos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy fotos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fotos' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (storage.filename(name) = 'borrada.jpg'
          and public.is_active()
          and (private.can_see(((storage.foldername(name))[1])::uuid)
               or private.has_match_with(((storage.foldername(name))[1])::uuid)))
      or (storage.filename(name) = 'nitida.jpg'
          and public.is_active()
          and private.has_match_with(((storage.foldername(name))[1])::uuid))
    )
  );
