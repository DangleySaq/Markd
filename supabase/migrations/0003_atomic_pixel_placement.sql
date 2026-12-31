-- Atomic, server-only pixel placement RPC.
-- The Edge Function authenticates the user, then invokes this function with
-- the verified user ID using its server-side Supabase admin client.

create or replace function public.place_pixel(
  p_actor_id uuid,
  p_world text,
  p_x bigint,
  p_y bigint,
  p_color text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_chunk_x bigint;
  v_chunk_y bigint;
  v_local_x integer;
  v_local_y integer;
  v_local_index integer;
  v_revision bigint;
  v_response jsonb;
begin
  if p_actor_id is null or p_idempotency_key is null then
    raise exception 'actor and idempotency key are required' using errcode = '22023';
  end if;
  if p_world not in ('controlled', 'anarchy') then
    raise exception 'invalid world' using errcode = '22023';
  end if;
  if p_x is null or p_y is null
     or abs(p_x::numeric) > 9007199254740991
     or abs(p_y::numeric) > 9007199254740991 then
    raise exception 'coordinates must be safe integers' using errcode = '22023';
  end if;
  if p_color is null or p_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'invalid colour' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_actor_id::text, 0)
  );

  select response into v_response
  from public.pixel_idempotency
  where actor_id = p_actor_id and idempotency_key = p_idempotency_key;

  if found then
    return v_response;
  end if;

  v_chunk_x := floor(p_x::numeric / 256)::bigint;
  v_chunk_y := floor(p_y::numeric / 256)::bigint;
  v_local_x := (p_x - v_chunk_x * 256)::integer;
  v_local_y := (p_y - v_chunk_y * 256)::integer;
  v_local_index := v_local_y * 256 + v_local_x;

  insert into public.world_chunks (world, chunk_x, chunk_y, revision, pixels, updated_at)
  values (
    p_world, v_chunk_x, v_chunk_y, 1,
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('i', v_local_index, 'c', pg_catalog.lower(p_color))
    ),
    pg_catalog.now()
  )
  on conflict (world, chunk_x, chunk_y) do update
  set revision = public.world_chunks.revision + 1,
      pixels = (
        select pg_catalog.coalesce(
          pg_catalog.jsonb_agg(entry order by (entry->>'i')::integer),
          '[]'::jsonb
        )
        from pg_catalog.jsonb_array_elements(public.world_chunks.pixels) as entry
        where (entry->>'i')::integer <> v_local_index
      ) || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('i', v_local_index, 'c', pg_catalog.lower(p_color))
      ),
      updated_at = pg_catalog.now()
  returning revision into v_revision;

  insert into public.world_changes (world, x, y, color, chunk_revision, actor_id)
  values (p_world, p_x, p_y, pg_catalog.lower(p_color), v_revision, p_actor_id);

  v_response := pg_catalog.jsonb_build_object(
    'ok', true,
    'world', p_world,
    'x', p_x,
    'y', p_y,
    'color', pg_catalog.lower(p_color),
    'chunk', pg_catalog.jsonb_build_object('x', v_chunk_x, 'y', v_chunk_y),
    'revision', v_revision
  );

  insert into public.pixel_idempotency (actor_id, idempotency_key, response)
  values (p_actor_id, p_idempotency_key, v_response);

  return v_response;
end;
$$;

revoke all on function public.place_pixel(uuid, text, bigint, bigint, text, uuid)
  from public, anon, authenticated;
grant execute on function public.place_pixel(uuid, text, bigint, bigint, text, uuid)
  to service_role;
