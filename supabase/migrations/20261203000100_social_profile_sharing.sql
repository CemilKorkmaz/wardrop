-- Profil fotoğrafı ve bağlantı ile dolap paylaşımı
alter table public.profiles
  add column if not exists avatar_url text;

-- "Dolabım bağlantı ile görüntülenebilsin" açıkken, genel parçalar
-- uygulamaya giriş yapmış kişilerce bağlantı üzerinden görüntülenebilir.
drop policy if exists "public shared wardrobe items" on public.wardrobe_items;
create policy "public shared wardrobe items"
  on public.wardrobe_items for select
  to authenticated
  using (
    is_public
    and exists (
      select 1
      from public.profiles p
      where p.id = owner_id and p.closet_public
    )
  );

-- Önceki storage kuralındaki i.image_path = i.name karşılaştırması
-- objects.name yerine wardrobe_items.name alanına bakıyordu.
drop policy if exists "wardrobe images owner or friend read" on storage.objects;
create policy "wardrobe images owner or friend read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'wardrobe'
    and (
      (storage.foldername(name))[1] = (auth.uid())::text
      or exists (
        select 1
        from public.wardrobe_items i
        join public.profiles p on p.id = i.owner_id
        where i.image_path = storage.objects.name
          and i.is_public
          and (
            p.closet_public
            or public.are_friends(i.owner_id, auth.uid())
          )
      )
    )
  );