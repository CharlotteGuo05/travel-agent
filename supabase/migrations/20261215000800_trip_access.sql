-- Opaque owner-facing handles. Never expose token digests or account IDs.
alter table travel.share_links add column handle uuid not null default gen_random_uuid() unique;
alter table travel.invitations add column handle uuid not null default gen_random_uuid() unique;
alter table travel.trip_members add column handle uuid not null default gen_random_uuid() unique;
