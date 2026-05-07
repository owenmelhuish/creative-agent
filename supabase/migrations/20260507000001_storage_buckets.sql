-- =====================================================================
-- Storage buckets — public read, service-role-only writes.
-- v1 has no auth; the service_role bypasses RLS, so all writes are
-- routed through Next.js API routes using SUPABASE_SERVICE_ROLE_KEY.
-- =====================================================================

insert into storage.buckets (id, name, public)
values
  ('reference-images', 'reference-images', true),
  ('brand-grids', 'brand-grids', true),
  ('session-uploads', 'session-uploads', true)
on conflict (id) do nothing;

-- Public SELECT policies — anyone with the URL can read assets.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'pa_public_read_reference_images'
  ) then
    create policy "pa_public_read_reference_images"
      on storage.objects for select
      using (bucket_id = 'reference-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'pa_public_read_brand_grids'
  ) then
    create policy "pa_public_read_brand_grids"
      on storage.objects for select
      using (bucket_id = 'brand-grids');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'pa_public_read_session_uploads'
  ) then
    create policy "pa_public_read_session_uploads"
      on storage.objects for select
      using (bucket_id = 'session-uploads');
  end if;
end $$;

-- No INSERT/UPDATE/DELETE policies are defined for anon or authenticated
-- roles. The service_role bypasses RLS, so all writes happen server-side.
