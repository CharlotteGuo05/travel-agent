do $$
begin
  if not exists (select from travel.trip_tracks where id='30000000-0000-4000-8000-000000000001'
    and title='River walk' and planning_state='itinerary')
    or (select count(*) from travel.trip_members) <> 2
    or has_table_privilege('anon','travel.trips','SELECT')
    or has_table_privilege('authenticated','travel.trip_tracks','SELECT')
  then raise exception 'Restored trip data or access rules differ from fixtures';
  end if;
end $$;
