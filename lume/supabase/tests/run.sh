#!/usr/bin/env bash
# Runs every *.test.sql against a throwaway Postgres 16 that holds the Supabase
# shim, all migrations and the test helpers. Each test file gets a fresh copy.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
migrations="$here/../migrations"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
dir="$(mktemp -d /tmp/lume-pg.XXXXXX)"
port=$((54000 + RANDOM % 1000))

# initdb refuses to run as root; in the cloud container we are root.
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
cleanup() {
  as_pg "$PG_BIN/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$dir"
}
trap cleanup EXIT
if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; fi

as_pg "$PG_BIN/initdb" -D "$dir/data" -A trust -U postgres >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$dir/data" -o "-p $port -k $dir -c listen_addresses= -c wal_level=logical" -l "$dir/log" -w start >/dev/null

sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -p "$port" -U postgres "$@"; }

sql -d postgres -c "create database lume_template"
sql -d lume_template -f "$here/shim.sql" >/dev/null
for f in "$migrations"/*.sql; do
  [ -e "$f" ] || continue
  sql -d lume_template -f "$f" >/dev/null
done
sql -d lume_template -f "$here/helpers.sql" >/dev/null

fail=0
n=0
for t in "$here"/*.test.sql; do
  n=$((n + 1))
  sql -d postgres -c "create database t$n template lume_template"
  if sql -d "t$n" -f "$t" >/dev/null; then
    echo "ok   $(basename "$t")"
  else
    echo "FAIL $(basename "$t")"
    fail=1
  fi
done
[ "$n" -gt 0 ] || { echo "no tests found"; exit 1; }
exit "$fail"
