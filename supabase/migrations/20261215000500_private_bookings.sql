-- Keep private booking files out of the shared Trip Track gallery.
create table travel.private_bookings (
  track_id uuid not null references travel.trip_tracks on delete cascade,
  user_id uuid not null references travel.users on delete cascade,
  payload bytea not null check(octet_length(payload) <= 4100000),
  primary key(track_id,user_id)
);
alter table travel.private_bookings enable row level security;
revoke all on travel.private_bookings from public,anon,authenticated;
grant select,insert,update,delete on travel.private_bookings to service_role;
