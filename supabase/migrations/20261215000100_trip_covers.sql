-- Small, normalized WebP covers only. Keep storage paths available for future media.
alter table travel.trips
  add column cover_image bytea check (octet_length(cover_image) between 1 and 524288),
  add constraint one_cover check (num_nonnulls(cover_path, cover_emoji, cover_image) <= 1);
