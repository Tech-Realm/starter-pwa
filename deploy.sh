#!/bin/sh
# Deploy this static site to Cloudflare Pages in YOUR account, in one command.
#   ./deploy.sh [project-name]        (needs Node; first run asks you to log in: npx wrangler login,
#                                      or set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID)
# It copies only the files the site serves into dist/ (no README, tests, scripts or pack files) and uploads that.
set -eu
cd "$(dirname "$0")"
NAME="${1:-$(basename "$PWD")}"
if [ -f package.json ] && grep -q '"build"' package.json; then npm run build --silent; fi
rm -rf dist && mkdir dist
tar -cf - \
  --exclude './dist' --exclude './.git' --exclude './.github' --exclude './.logicpacks' --exclude './.gitignore' \
  --exclude './.env*' --exclude './node_modules' --exclude './README.md' --exclude './AGENTS.md' --exclude './LICENSE' \
  --exclude './Dockerfile' --exclude './.dockerignore' --exclude './dev.sh' --exclude './deploy.sh' --exclude './package.json' \
  --exclude './package-lock.json' --exclude './scripts' --exclude './tests' --exclude './docs' --exclude '.DS_Store' . | tar -xf - -C dist
[ -f dist/index.html ] || { echo "dist/index.html is missing" >&2; exit 1; }
npx --yes wrangler@4 pages project create "$NAME" --production-branch main >/dev/null 2>&1 || true
npx --yes wrangler@4 pages deploy dist --project-name "$NAME" --branch main --commit-dirty=true
