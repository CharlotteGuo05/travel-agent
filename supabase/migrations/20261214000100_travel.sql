-- Server-only tables. Never expose this schema through the browser Data API.
create schema travel;
revoke all on schema travel from public, anon, authenticated;
grant usage on schema travel to service_role;

create table travel.users (
  id uuid primary key default gen_random_uuid(),
  user_id_hash bytea not null unique check (octet_length(user_id_hash) = 32),
  user_id_ciphertext bytea not null,
  display_name text not null default 'Traveler' check (display_name ~ '[^[:space:]]'),
  avatar_path text,
  created_at timestamptz not null default now()
);

create table travel.sessions (
  token_hash bytea primary key check (octet_length(token_hash) = 32),
  user_id uuid not null references travel.users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create index sessions_user on travel.sessions (user_id);

create table travel.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references travel.users,
  city text not null check (city ~ '[^[:space:]]'),
  country text not null check (country ~ '[^[:space:]]'),
  time_zone text not null,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  cover_emoji text,
  cover_path text,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  check (num_nonnulls(cover_emoji, cover_path) <= 1)
);
create index trips_owner_date on travel.trips (owner_id, start_date);

create table travel.trip_members (
  trip_id uuid not null references travel.trips on delete cascade,
  user_id uuid not null references travel.users on delete cascade,
  role text not null check (role in ('viewer','editor')),
  primary key (trip_id, user_id)
);
create index members_user on travel.trip_members (user_id);

create table travel.trip_tracks (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references travel.trips on delete cascade,
  kind text not null check (kind in ('flight','hotel','restaurant','reservation','activity')),
  title text not null check (title ~ '[^[:space:]]'),
  status text not null default 'pending' check (status in ('pending','booked')),
  local_date date not null,
  end_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  time_zone text not null,
  end_time_zone text,
  location text,
  place_id text,
  airline text,
  flight_number text,
  departure_airport text,
  arrival_airport text,
  notes text,
  bring text,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  unique (trip_id, id),
  check (starts_at is null or (starts_at at time zone time_zone)::date = local_date),
  check (ends_at is null or (starts_at is not null and ends_at > starts_at and
    (ends_at at time zone coalesce(end_time_zone,time_zone))::date = coalesce(end_date,local_date))),
  check (kind = 'flight' or end_date is null or end_date >= local_date),
  check (kind <> 'hotel' or end_date is not null),
  check (kind <> 'flight' or num_nulls(airline,flight_number,departure_airport,
    arrival_airport,starts_at,ends_at,end_date,end_time_zone) = 0)
);
create index tracks_day on travel.trip_tracks (trip_id, local_date, starts_at);
create index tracks_arrival on travel.trip_tracks (trip_id, end_date) where end_date is not null;

-- Serialize date edits on the parent row so a concurrent Trip Track cannot fall outside it.
create function travel.validate_dates() returns trigger language plpgsql
set search_path = pg_catalog as $$
declare
  first_day date;
  last_day date;
begin
  perform timezone(new.time_zone, now());
  if tg_table_name = 'trips' then
    if tg_op = 'UPDATE' and exists (
      select from travel.trip_tracks where trip_id = new.id and
      (local_date not between new.start_date and new.end_date or
       end_date not between new.start_date and new.end_date)
    ) then
      raise check_violation using message = 'Trip dates exclude a Trip Track';
    end if;
  else
    if new.end_time_zone is not null then
      perform timezone(new.end_time_zone, now());
    end if;
    select start_date, end_date into first_day, last_day
      from travel.trips where id = new.trip_id for no key update;
    if new.local_date not between first_day and last_day or
       new.end_date not between first_day and last_day then
      raise check_violation using message = 'Trip Track outside Trip dates';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  return new;
end $$;
create trigger validate_trip before insert or update on travel.trips
  for each row execute function travel.validate_dates();
create trigger validate_track before insert or update on travel.trip_tracks
  for each row execute function travel.validate_dates();

create table travel.attachments (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references travel.trip_tracks on delete cascade,
  uploader_id uuid not null references travel.users,
  kind text not null check (kind in ('photo','qr','email','booking_link','confirmation')),
  visibility text not null default 'only_me' check (visibility in ('only_me','trip_members')),
  object_path text,
  ciphertext bytea,
  check (kind <> 'email' or visibility = 'only_me'),
  check (num_nonnulls(object_path, ciphertext) = 1),
  check ((kind in ('photo','qr')) = (object_path is not null))
);
create index attachments_track on travel.attachments (track_id);

create table travel.share_links (
  token_hash bytea primary key check (octet_length(token_hash) = 32),
  trip_id uuid not null references travel.trips on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index links_trip on travel.share_links (trip_id);

create table travel.invitations (
  token_hash bytea primary key check (octet_length(token_hash) = 32),
  trip_id uuid not null references travel.trips on delete cascade,
  role text not null check (role in ('viewer','editor')),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  revoked_at timestamptz
);
create index invitations_trip on travel.invitations (trip_id);

create table travel.threads (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references travel.trips on delete cascade,
  author_id uuid not null references travel.users,
  body text not null check (body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  resolution text check (resolution in ('added','cancelled')),
  resolved_at timestamptz,
  resolved_by uuid references travel.users,
  track_id uuid,
  -- Keep the resolution and replies when a linked Trip Track disappears.
  foreign key (trip_id, track_id) references travel.trip_tracks (trip_id, id)
    on delete set null (track_id),
  check (num_nonnulls(resolution, resolved_at, resolved_by) in (0,3)),
  check (track_id is null or resolution is not distinct from 'added')
);
create index threads_trip on travel.threads (trip_id, resolution, created_at desc);

-- A new 'added' resolution needs a link. A later FK deletion changes only track_id.
create function travel.validate_resolution() returns trigger language plpgsql
set search_path = pg_catalog as $$
begin
  if new.resolution = 'added' and new.track_id is null then
    raise check_violation using message = 'Select a Trip Track before resolving';
  end if;
  return new;
end $$;
create trigger validate_resolution before insert or update of resolution on travel.threads
  for each row execute function travel.validate_resolution();

create table travel.replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references travel.threads on delete cascade,
  author_id uuid not null references travel.users,
  body text not null check (body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index replies_thread on travel.replies (thread_id, created_at);

-- No client policies. Supabase service_role bypasses RLS; authorize each request in the API.
do $$
declare
  target regclass;
begin
  for target in select oid::regclass from pg_class
    where relnamespace = 'travel'::regnamespace and relkind = 'r'
  loop
    execute format('alter table %s enable row level security', target);
  end loop;
end $$;
revoke all on all tables in schema travel from public, anon, authenticated;
revoke execute on all functions in schema travel from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema travel to service_role;
