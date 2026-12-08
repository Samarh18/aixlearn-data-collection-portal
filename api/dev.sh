#!/bin/bash
# Runs the website connected to the server, on this computer only. Ctrl+C stops it.
#   ./api/dev.sh           keep the saved test data
#   ./api/dev.sh --reset   start with an empty database (needed after schema changes)
set -euo pipefail
cd "$(dirname "$0")"
if [ -s "$HOME/.nvm/nvm.sh" ]; then set +u; . "$HOME/.nvm/nvm.sh" >/dev/null; nvm use 22 >/dev/null; set -u; fi
export LC_ALL=en_US.UTF-8
npm run build --silent
exec node scripts/dev.mjs "$@"
