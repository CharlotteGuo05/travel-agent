-- Only ordinary photos get opaque gallery handles. File contents stay encrypted.
create table travel.booking_photos (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null,
  user_id uuid not null,
  position smallint not null check (position between 0 and 7),
  shared boolean not null default false,
  unique (track_id,user_id,position),
  foreign key (track_id,user_id) references travel.private_bookings(track_id,user_id) on delete cascade
);
alter table travel.booking_photos enable row level security;
revoke all on travel.booking_photos from public,anon,authenticated;
grant select,insert,delete on travel.booking_photos to service_role;
