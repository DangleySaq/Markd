-- Markd query and RLS policy tuning.
create index if not exists lucky_pixel_claims_actor_id_idx
  on public.lucky_pixel_claims (actor_id);

create index if not exists world_changes_actor_id_idx
  on public.world_changes (actor_id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
