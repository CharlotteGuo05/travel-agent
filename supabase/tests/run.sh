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
