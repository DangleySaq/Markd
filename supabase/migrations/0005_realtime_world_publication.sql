do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'world_chunks'
  ) then
    execute 'alter publication supabase_realtime add table public.world_chunks';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'world_changes'
  ) then
    execute 'alter publication supabase_realtime add table public.world_changes';
  end if;
end
$$;
