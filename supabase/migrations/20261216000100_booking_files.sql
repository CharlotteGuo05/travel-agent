-- Existing inline bookings remain readable. New attachments live outside the JSON.
alter table travel.booking_photos drop constraint booking_photos_position_check,
  add constraint booking_photos_position_check check (position between 0 and 49);
create table travel.booking_files (
  id uuid primary key,
  trip_id uuid not null references travel.trips on delete cascade,
  user_id uuid not null references travel.users on delete cascade,
  track_id uuid references travel.trip_tracks on delete cascade,
  created_at timestamptz not null default now(),
  size integer not null check (size between 1 and 100000000),
  mime text not null check (mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  shared boolean not null default false
);
create index booking_files_owner on travel.booking_files(user_id,track_id);
create index booking_files_staged on travel.booking_files(created_at) where track_id is null;
create table travel.booking_parts (
  file_id uuid references travel.booking_files on delete cascade,
  part smallint check (part between 0 and 49),
  payload bytea not null check (octet_length(payload) between 29 and 2000028),
  primary key(file_id,part)
);
alter table travel.booking_files enable row level security;
alter table travel.booking_parts enable row level security;
revoke all on travel.booking_files,travel.booking_parts from public,anon,authenticated;
grant select,insert,update,delete on travel.booking_files,travel.booking_parts to service_role;
