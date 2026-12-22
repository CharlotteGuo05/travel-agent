-- Existing plans keep their identity, timestamps, version and booking status.
alter table travel.trip_tracks
  add column planning_state text not null default 'itinerary'
    check (planning_state in ('itinerary','wishlist')),
  add column estimated_duration_minutes integer check (estimated_duration_minutes > 0),
  alter column local_date drop not null,
  add constraint track_schedule check (
    (planning_state = 'itinerary' and local_date is not null) or
    (planning_state = 'wishlist' and num_nonnulls(local_date,end_date,starts_at,ends_at) = 0)
  ),
  -- The last two table checks in the original travel migration.
  drop constraint trip_tracks_check3,
  drop constraint trip_tracks_check4,
  add constraint scheduled_hotel check (
    planning_state = 'wishlist' or kind <> 'hotel' or end_date is not null
  ),
  add constraint scheduled_flight check (
    planning_state = 'wishlist' or kind <> 'flight' or
    num_nulls(airline,flight_number,departure_airport,arrival_airport,
      starts_at,ends_at,end_date,end_time_zone) = 0
  );
create index wishlist_by_type on travel.trip_tracks (trip_id,kind,created_at desc,id)
  where planning_state = 'wishlist';
