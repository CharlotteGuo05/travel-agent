-- Ranks order flexible stops only. They are never used as scheduled instants.
alter table travel.trip_tracks
  add column sort_key double precision,
  add column time_band text check (time_band in ('Early morning','Morning','Noon','Afternoon','Evening','Night')),
  add column saved_schedule jsonb,
  add constraint saved_schedule_only_on_wishlist check (saved_schedule is null or planning_state='wishlist'),
  drop constraint scheduled_hotel,
  drop constraint scheduled_flight,
  add constraint scheduled_hotel check (kind <> 'hotel' or end_date is not null or starts_at is null),
  add constraint scheduled_flight check (kind <> 'flight' or
    (starts_at is null and ends_at is null and end_date is null) or
    num_nulls(airline,flight_number,departure_airport,arrival_airport,
      starts_at,ends_at,end_date,end_time_zone) = 0);
