-- Keep this contract current when adding migrations. Only catalog metadata is read.
do $$
declare
  missing text;
begin
  select string_agg(name, ', ' order by name) into missing
  from unnest(array['users','sessions','trips','trip_members','trip_tracks',
    'attachments','share_links','invitations','threads','replies','auth_limits',
    'private_bookings','booking_photos','booking_files','booking_parts']) as required(name)
  where to_regclass('travel.' || name) is null;
  if missing is not null then
    raise exception 'Missing travel tables: %', missing using errcode='P0022';
  end if;

  select string_agg(name, ', ' order by name) into missing
  from (values
    ('planning_state','text',true),('estimated_duration_minutes','integer',false),
    ('sort_key','double precision',false),('time_band','text',false),
    ('saved_schedule','jsonb',false),('hotel_rest','boolean',true),
    ('local_date','date',false)
  ) as required(name, kind, mandatory)
  where not exists (
    select from pg_attribute a where a.attrelid='travel.trip_tracks'::regclass
      and a.attname=name and not a.attisdropped and a.attnotnull=mandatory
      and format_type(a.atttypid,a.atttypmod)=kind
  );
  if missing is not null then
    raise exception 'Missing or incompatible trip_tracks columns: %', missing using errcode='P0022';
  end if;

  select string_agg(name, ', ' order by name) into missing
  from unnest(array['track_schedule','scheduled_hotel','scheduled_flight',
    'saved_schedule_only_on_wishlist','hotel_rest_single_stop','trip_tracks_time_band_check']) as required(name)
  where not exists (
    select from pg_constraint c where c.conrelid='travel.trip_tracks'::regclass
      and c.conname=name and c.convalidated
  );
  if missing is not null then
    raise exception 'Missing trip_tracks constraints: %', missing using errcode='P0022';
  end if;
  if to_regclass('travel.wishlist_by_type') is null then
    raise exception 'Missing wishlist_by_type index' using errcode='P0022';
  end if;
end $$;
