-- A cover or dates may be the first edit, before a location is known.
alter table travel.trips
  alter column city drop not null,
  alter column country drop not null,
  add constraint trip_location_pair check ((city is null) = (country is null));
