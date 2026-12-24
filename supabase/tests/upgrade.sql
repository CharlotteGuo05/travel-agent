do $$
begin
  if not exists (select from original_tracks)
    or (select count(*) from original_tracks) <> (select count(*) from travel.trip_tracks)
    or exists (
      select from original_tracks o where not exists (
        select from travel.trip_tracks t
        where to_jsonb(t) @> o.record and t.planning_state = 'itinerary'
          and t.estimated_duration_minutes is null and t.sort_key is null
      )
    )
  then raise exception 'Existing itinerary changed during upgrade';
  end if;
end $$;
