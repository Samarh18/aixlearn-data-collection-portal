#!/bin/bash
# Starts a throwaway database, storage emulator and API, runs the tests, stops everything.
# Needs: PostgreSQL 16, Azurite and Functions Core Tools. All data is made up.
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-/opt/homebrew/opt/postgresql@16/bin}
export LC_ALL=en_US.UTF-8
work=$(mktemp -d)
export DATABASE_URL="postgres://localhost:5499/aixlearn_test"
export AUTH_SECRET="test-only-secret-test-only-secret-0000"
export ID_KEY="$(head -c 32 /dev/urandom | base64)"
export MAIL_MODE=local MAIL_FILE="$work/mail.jsonl"
export AzureWebJobsStorage="UseDevelopmentStorage=true" FUNCTIONS_WORKER_RUNTIME=node

azurite_pid="" func_pid=""
stop() {
  [ -n "$func_pid" ] && kill "$func_pid" 2>/dev/null
  [ -n "$azurite_pid" ] && kill "$azurite_pid" 2>/dev/null
  "$PGBIN/pg_ctl" -D "$work/pg" stop -m fast >/dev/null 2>&1
  echo "logs: $work"
}
trap stop EXIT

npm run build --silent
"$PGBIN/initdb" -D "$work/pg" >/dev/null
"$PGBIN/pg_ctl" -D "$work/pg" -o "-p 5499 -c unix_socket_directories=''" -l "$work/pg.log" -w start >/dev/null
"$PGBIN/createdb" -h localhost -p 5499 aixlearn_test
for f in db/schema.sql db/seed.sql; do "$PGBIN/psql" -q -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -f "$f"; done
"$PGBIN/psql" -q -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -f db/schema.test.sql

azurite --silent --location "$work/azurite" >"$work/azurite.log" 2>&1 & azurite_pid=$!
func start --port 7099 >"$work/func.log" 2>&1 & func_pid=$!
for _ in $(seq 60); do curl -sf http://localhost:7099/api/health >/dev/null && break; perl -e 'select(undef,undef,undef,0.5)'; done

API=http://localhost:7099/api node --test test/*.test.mjs
