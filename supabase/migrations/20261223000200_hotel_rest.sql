alter table travel.trip_tracks
  add column hotel_rest boolean not null default false,
  add constraint hotel_rest_single_stop check (not hotel_rest or
    (kind='hotel' and num_nonnulls(starts_at,ends_at,end_date,saved_schedule)=0)),
  drop constraint trip_tracks_time_band_check;

update travel.trip_tracks set time_band = case time_band
  when 'Early morning' then 'Morning'
  when 'Noon' then 'Afternoon'
  when 'Night' then 'Evening' end
where time_band in ('Early morning','Noon','Night');

alter table travel.trip_tracks add constraint trip_tracks_time_band_check
  check (time_band in ('Morning','Afternoon','Evening'));
