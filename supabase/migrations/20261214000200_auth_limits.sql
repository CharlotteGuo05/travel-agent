-- Short-lived counters shared by all application instances. No raw IPs or UserIDs.
create table travel.auth_limits (
  bucket bytea primary key,
  attempts integer not null check (attempts > 0),
  expires_at timestamptz not null
);
create index auth_limits_expiry on travel.auth_limits (expires_at);
alter table travel.auth_limits enable row level security;
revoke all on travel.auth_limits from public, anon, authenticated;
grant select, insert, update, delete on travel.auth_limits to service_role;
