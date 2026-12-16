-- 25 MB of files expands to ~33.34 MB as Base64. Allow room for
-- file names, metadata, the encryption nonce and authentication tag.
alter table travel.private_bookings
  drop constraint private_bookings_payload_check,
  add constraint private_bookings_payload_check check (octet_length(payload) <= 34000000);

alter table travel.booking_photos
  drop constraint booking_photos_position_check,
  add constraint booking_photos_position_check check (position between 0 and 19);
