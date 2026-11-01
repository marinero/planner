#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if ! docker exec marinero_postgres psql -U marinero -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'planner'" | grep -q 1; then
  docker exec marinero_postgres psql -U marinero -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE planner OWNER marinero"
fi

docker exec -i marinero_postgres psql -U marinero -d planner -v ON_ERROR_STOP=1 < "$ROOT/db/init.sql"
echo "planner database is ready"
