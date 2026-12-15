-- Ordered, immutable-at-creation snapshot of the selected GeoNames records.
-- Existing Trips keep their original city, country and zone until edited.
alter table travel.trips add column destinations jsonb not null default '[]'::jsonb
  check (jsonb_typeof(destinations) = 'array');
