#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# No published ports, persistent volumes, or project credentials.
db=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17)
trap 'docker rm -f "$db" >/dev/null' EXIT
for attempt in {1..60}; do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres -q; then break; fi
  sleep 1
done
docker exec "$db" pg_isready -h 127.0.0.1 -U postgres
cat supabase/tests/roles.sql supabase/migrations/*.sql \
  supabase/tests/fixtures.sql supabase/tests/schema.sql |
  docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres

# Repeat on populated pre-Wishlist tables, using the same disposable cluster.
docker exec "$db" createdb -U postgres upgrade_test
{
  for migration in supabase/migrations/*.sql; do
    if [[ "$migration" == "supabase/migrations/20261222000100_wishlist.sql" ]]; then
      cat supabase/tests/fixtures.sql
      echo 'create temp table original_tracks as select to_jsonb(t) as record from travel.trip_tracks t;'
    fi
    cat "$migration"
  done
  cat supabase/tests/upgrade.sql
} | docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d upgrade_test

# Restore a logical backup inside this disposable cluster. Include permissions.
docker exec "$db" createdb -U postgres restore_test
docker exec "$db" pg_dump -U postgres -Fc -d upgrade_test |
  docker exec -i "$db" pg_restore -U postgres -d restore_test --exit-on-error
cat supabase/release-check.sql supabase/tests/restore.sql supabase/tests/schema.sql |
  docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d restore_test

# A production build must accept the upgraded schema and reject a missing field.
docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d upgrade_test < supabase/release-check.sql
docker exec "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d upgrade_test -c 'alter table travel.trip_tracks rename hotel_rest to missing_field'
if output=$(docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d upgrade_test < supabase/release-check.sql 2>&1); then
  echo "Release check accepted an incomplete schema" >&2
  exit 1
fi
grep -F 'Missing or incompatible trip_tracks columns: hotel_rest' <<<"$output"
