-- Fail on any unexpected success or wrong SQLSTATE.
set role service_role;
do $$
declare
  owner_key uuid := '10000000-0000-4000-8000-000000000001';
  chicago uuid := '20000000-0000-4000-8000-000000000001';
  walk uuid := '30000000-0000-4000-8000-000000000001';
begin
  begin
    insert into travel.users (user_id_hash, user_id_ciphertext)
      select user_id_hash, 'other' from travel.users where id = owner_key;
    raise exception 'duplicate UserID accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into travel.trips (owner_id, city, country, time_zone, start_date, end_date)
      values (owner_key,'A','B','UTC','2027-05-16','2027-05-14');
    raise exception 'reversed Trip dates accepted';
  exception when check_violation then null;
  end;
  begin
    update travel.trips set end_date = '2027-05-15' where id = chicago;
    raise exception 'Trip shrunk past a Trip Track';
  exception when check_violation then null;
  end;
  begin
    update travel.trip_tracks set local_date = '2027-05-17' where id = walk;
    raise exception 'out-of-range Trip Track accepted';
  exception when check_violation then null;
  end;
  update travel.trip_tracks set status = 'booked' where id = walk and version = 1;
  if not found then raise exception 'missing initial version'; end if;
  update travel.trip_tracks set status = 'pending' where id = walk and version = 1;
  if found then raise exception 'stale write succeeded'; end if;

  insert into travel.trip_tracks
    (trip_id,kind,title,local_date,end_date,time_zone,end_time_zone,
     starts_at,ends_at,airline,flight_number,departure_airport,arrival_airport)
  values (chicago,'flight','Overnight','2027-05-14','2027-05-15',
          'America/Los_Angeles','America/Chicago','2027-05-14 23:00-07',
          '2027-05-15 05:00-05','Demo','ZZ1','LAX','ORD');
  insert into travel.attachments (track_id,uploader_id,kind,ciphertext)
    values (walk,owner_key,'email','dummy');
  begin
    update travel.attachments set visibility = 'trip_members' where track_id = walk;
    raise exception 'email exposed to members';
  exception when check_violation then null;
  end;
  begin
    update travel.replies set body = E' \t\n';
    raise exception 'blank reply accepted';
  exception when check_violation then null;
  end;
  begin
    update travel.threads set resolution = 'added', resolved_at = now(), resolved_by = owner_key;
    raise exception 'resolved without selecting a Trip Track';
  exception when check_violation then null;
  end;
  begin
    update travel.threads set trip_id = '20000000-0000-4000-8000-000000000002',
      resolution = 'added', resolved_at = now(), resolved_by = owner_key, track_id = walk;
    raise exception 'cross-Trip link accepted';
  exception when foreign_key_violation then null;
  end;
  update travel.threads set resolution = 'added', resolved_at = now(),
    resolved_by = owner_key, track_id = walk;
  delete from travel.trip_tracks where id = walk;
  if not exists (select from travel.threads t join travel.replies r on t.id = r.thread_id
                 where t.resolution = 'added' and t.track_id is null)
     or exists (select from travel.attachments where track_id = walk) then
    raise exception 'incorrect Trip Track deletion behavior';
  end if;
  delete from travel.trips where id = chicago;
  if exists (select from travel.replies) or exists (select from travel.trip_members)
     or exists (select from travel.trip_tracks) then
    raise exception 'Trip deletion left orphan rows';
  end if;
end $$;
reset role;

do $$
begin
  if exists (select from pg_class where relnamespace = 'travel'::regnamespace
             and relkind = 'r' and not relrowsecurity) then
    raise exception 'RLS disabled';
  end if;
end $$;
set role anon;
do $$
begin
  perform * from travel.users;
  raise exception 'anonymous read permitted';
exception when insufficient_privilege then null;
end $$;
reset role;
set role authenticated;
do $$
begin
  perform * from travel.trips;
  raise exception 'direct client read permitted';
exception when insufficient_privilege then null;
end $$;
reset role;
