#!/usr/bin/env bash
# Start the local PostgreSQL server that stores data in .pgdata (repo root).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="$ROOT/backend/node_modules/@embedded-postgres/linux-x64/native/bin"

if [ ! -d "$ROOT/.pgdata" ]; then
  echo "Initialising PostgreSQL data directory..."
  "$PGBIN/initdb" -D "$ROOT/.pgdata" -U postgres --auth=trust -E UTF8 >/dev/null
fi

# Remove stale socket lock left by a previous process.
rm -f /tmp/.s.PGSQL.5432 /tmp/.s.PGSQL.5432.lock "$ROOT/.pgdata/postmaster.pid"

"$PGBIN/pg_ctl" -D "$ROOT/.pgdata" -l "$ROOT/.pgdata/server.log" \
  -o "-p 5432 -k /tmp -h 127.0.0.1" start
echo "PostgreSQL started on 127.0.0.1:5432 (data: .pgdata)"
