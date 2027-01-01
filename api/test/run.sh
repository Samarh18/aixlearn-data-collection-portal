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
export PSEUDONYM_KEY="$(head -c 32 /dev/urandom | xxd -p -c 64)"
export MAIL_MODE=local MAIL_FILE="$work/mail.jsonl" SITE_URL="https://portal.test" REMINDERS=on
# Its own storage emulator and throwaway account, so it never touches the one dev.sh uses.
export AZURITE_ACCOUNTS="aixtest:$(head -c 64 /dev/urandom | base64 | tr -d '\n')"
storage="DefaultEndpointsProtocol=http;AccountName=aixtest;AccountKey=${AZURITE_ACCOUNTS#*:}"
storage="$storage;BlobEndpoint=http://127.0.0.1:10100/aixtest;QueueEndpoint=http://127.0.0.1:10101/aixtest;TableEndpoint=http://127.0.0.1:10102/aixtest;"
export AzureWebJobsStorage="$storage" STORAGE_CONNECTION="$storage" FUNCTIONS_WORKER_RUNTIME=node

azurite_pid="" func_pid=""
stop() {
  status=$?
  set +e  # every step must run, even if one process has already gone
  [ -n "$func_pid" ] && kill "$func_pid" 2>/dev/null
  [ -n "$azurite_pid" ] && kill "$azurite_pid" 2>/dev/null
  "$PGBIN/pg_ctl" -D "$work/pg" stop -m fast >/dev/null 2>&1
  # The throw-away folder is removed when everything passed; after a failure it stays so the logs can be read.
  if [ "$status" -eq 0 ]; then rm -rf "$work"; else echo "logs: $work"; fi
}
trap stop EXIT

npm run build --silent
"$PGBIN/initdb" -D "$work/pg" >/dev/null
"$PGBIN/pg_ctl" -D "$work/pg" -o "-p 5499 -c unix_socket_directories=''" -l "$work/pg.log" -w start >/dev/null
"$PGBIN/createdb" -h localhost -p 5499 aixlearn_test
for f in db/schema.sql db/seed.sql; do "$PGBIN/psql" -q -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -f "$f"; done
node scripts/load-courses.mjs
"$PGBIN/psql" -q -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -f db/schema.test.sql

azurite --silent --skipApiVersionCheck --blobPort 10100 --queuePort 10101 --tablePort 10102 --location "$work/azurite" >"$work/azurite.log" 2>&1 & azurite_pid=$!
func start --port 7099 >"$work/func.log" 2>&1 & func_pid=$!
for _ in $(seq 60); do curl -sf http://localhost:7099/api/health >/dev/null && break; perl -e 'select(undef,undef,undef,0.5)'; done

API=http://localhost:7099/api node --test --test-concurrency=1 test/*.test.mjs
