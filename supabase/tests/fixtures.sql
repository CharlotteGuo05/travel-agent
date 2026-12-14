-- Disposable examples only. No sign-in keys, sessions, or real bookings.
set role service_role;
insert into travel.users (id, user_id_hash, user_id_ciphertext, display_name)
select ('10000000-0000-4000-8000-00000000000' || n)::uuid,
       sha256(convert_to('fixture-' || n, 'UTF8')), 'dummy', 'Traveler ' || n
from generate_series(1, 3) n;

insert into travel.trips (id, owner_id, city, country, time_zone, start_date, end_date)
values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
   'Chicago','United States','America/Chicago','2027-05-14','2027-05-16'),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',
   'Denver','United States','America/Denver','2027-05-14','2027-05-14');

insert into travel.trip_members (trip_id, user_id, role) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','editor'),
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','viewer');

insert into travel.trip_tracks (id, trip_id, kind, title, local_date, time_zone)
values ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
        'activity','River walk','2027-05-16','America/Chicago');

insert into travel.threads (id, trip_id, author_id, body)
values ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000003','Walk along the river?');
insert into travel.replies (thread_id, author_id, body)
values ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','After lunch!');
reset role;
