#!/bin/bash
# Puts the current code on Azure. Needs: az (signed in), Node 22, zip.
# Usage: ./deploy.sh [api|site]   (no argument: both). Holds no secrets.
set -euo pipefail
cd "$(dirname "$0")"
GROUP=aixlearn-rg APP=aixlearn-api WEB=aixlearn-web
what=${1:-all}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT   # the build folders are only needed during this run
# Start clean: files left over from deleted code would otherwise be uploaded too.
rm -rf dist
npm run build --silent

if [[ $what == all || $what == api ]]; then
  mkdir "$work/api"
  cp -R dist host.json package.json package-lock.json "$work/api/"
  # Azure runs Linux, so fetch the Linux builds of native packages (the PDF checker).
  (cd "$work/api" && npm pkg delete scripts && npm ci --omit=dev --os=linux --cpu=x64 --libc=glibc --silent && zip -qr ../api.zip .)
  az functionapp deployment source config-zip -g $GROUP -n $APP --src "$work/api.zip" -o none
  echo "server code deployed"
fi

if [[ $what == all || $what == site ]]; then
  mkdir "$work/site"
  node scripts/make-site.mjs "$work/site"
  SWA_CLI_DEPLOYMENT_TOKEN=$(az staticwebapp secrets list -g $GROUP -n $WEB --query properties.apiKey -o tsv) \
    npx -y @azure/static-web-apps-cli@2 deploy "$work/site" --env production
  echo "website deployed"
fi
