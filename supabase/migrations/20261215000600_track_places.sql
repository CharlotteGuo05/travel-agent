alter table travel.trip_tracks
  add column activity_type text check (activity_type in ('Sightseeing','Entertainment','Shopping','Transportation','Other')),
  add column google_place_id text check (length(google_place_id) between 1 and 1024);
