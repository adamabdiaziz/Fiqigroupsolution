-- Fiqi Xirsi — kaydka sawirrada: rasiidyada iyo sawirrada ololaha
-- (photo storage: expense receipts and campaign covers)
--
-- Until now an expense's receipt and a campaign's cover were URL fields, and
-- nobody standing in a market with a phone has a URL for the photo they just
-- took. These two buckets let the portal take the photo directly.
--
-- rasiidyo (receipts) — PRIVATE.
--   Receipts can carry phone numbers and names, so they are readable only by
--   staff, through short-lived signed links. Treasurers upload; the committee
--   can read them, because checking the receipt is the point of approving.
--   There is deliberately NO update policy: once uploaded, a receipt cannot be
--   overwritten, so evidence attached to an approved expense cannot be swapped
--   afterwards. Only an administrator may delete one.
--
-- olole-sawirro (campaign covers) — PUBLIC read, staff write.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('rasiidyo', 'rasiidyo', false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('olole-sawirro', 'olole-sawirro', true, 3145728,
     array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------- receipts --
drop policy if exists "staff may read receipts" on storage.objects;
create policy "staff may read receipts"
  on storage.objects for select to authenticated
  using (bucket_id = 'rasiidyo' and public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "recorders may upload receipts" on storage.objects;
create policy "recorders may upload receipts"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'rasiidyo' and public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete receipts" on storage.objects;
create policy "maamule may delete receipts"
  on storage.objects for delete to authenticated
  using (bucket_id = 'rasiidyo' and public.has_role('maamule'));

-- ------------------------------------------------------ campaign covers --
-- Public bucket: anyone can fetch the image by URL without a policy, so only
-- writing needs one.
drop policy if exists "staff may upload campaign covers" on storage.objects;
create policy "staff may upload campaign covers"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'olole-sawirro' and public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete campaign covers" on storage.objects;
create policy "maamule may delete campaign covers"
  on storage.objects for delete to authenticated
  using (bucket_id = 'olole-sawirro' and public.has_role('maamule'));
