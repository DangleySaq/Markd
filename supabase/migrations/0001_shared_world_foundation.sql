-- Markd shared-world foundation.
-- Apply only to the dedicated Markd Supabase project, never to The Market.
-- All writes are server-authoritative through trusted Edge Functions/API routes.
-- No client-side policy grants direct pixel, reward, or idempotency writes.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 32),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.world_chunks (
  world text not null check (world in ('controlled', 'anarchy')),
  chunk_x bigint not null,
  chunk_y bigint not null,
  revision bigint not null default 0 check (revision >= 0),
  pixels jsonb not null default '[]'::jsonb check (jsonb_typeof(pixels) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (world, chunk_x, chunk_y)
);

create table if not exists public.world_changes (
  event_id uuid primary key default gen_random_uuid(),
  world text not null check (world in ('controlled', 'anarchy')),
  x bigint not null,
  y bigint not null,
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  chunk_revision bigint not null check (chunk_revision >= 1),
  actor_id uuid references auth.users(id) on delete set null,
  placed_at timestamptz not null default now()
);

create index if not exists world_changes_world_event_idx
  on public.world_changes (world, event_id);
create index if not exists world_changes_placed_at_idx
  on public.world_changes (placed_at desc);

-- Retry safety: one idempotency key per authenticated actor.
create table if not exists public.pixel_idempotency (
  actor_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (actor_id, idempotency_key)
);

-- Secret coordinates and claim validation data are deliberately isolated.
-- Never expose this table through PostgREST, Realtime, or client queries.
create table if not exists public.lucky_pixel_secrets (
  reward_id integer primary key,
  tier text not null check (tier in ('uncommon', 'rare', 'epic', 'legendary', 'mythical')),
  world text not null check (world in ('controlled', 'anarchy')),
  x bigint not null,
  y bigint not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (world, x, y)
);

create table if not exists public.lucky_pixel_claims (
  reward_id integer primary key references public.lucky_pixel_secrets(reward_id),
  actor_id uuid not null references auth.users(id),
  claimed_at timestamptz not null default now()
);

-- RLS is enabled everywhere. Public world reads are intentionally available;
-- all mutations and all reward/idempotency access happen through trusted server code.
alter table public.profiles enable row level security;
alter table public.world_chunks enable row level security;
alter table public.world_changes enable row level security;
alter table public.pixel_idempotency enable row level security;
alter table public.lucky_pixel_secrets enable row level security;
alter table public.lucky_pixel_claims enable row level security;

drop policy if exists "Profiles are readable by authenticated users" on public.profiles;
create policy "Profiles are readable by authenticated users"
  on public.profiles for select to authenticated using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "World chunks are publicly readable" on public.world_chunks;
create policy "World chunks are publicly readable"
  on public.world_chunks for select to anon, authenticated using (true);

drop policy if exists "World changes are publicly readable" on public.world_changes;
create policy "World changes are publicly readable"
  on public.world_changes for select to anon, authenticated using (true);

-- There are intentionally no INSERT/UPDATE/DELETE policies for chunks, changes,
-- idempotency records or reward tables. RLS blocks client writes and reads there.
