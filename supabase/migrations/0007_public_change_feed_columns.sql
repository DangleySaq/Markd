-- Keep actor identity out of the public world-change feed.
revoke select on table public.world_changes from anon, authenticated;
grant select (event_id, world, x, y, color, chunk_revision, placed_at)
  on table public.world_changes to anon, authenticated;
