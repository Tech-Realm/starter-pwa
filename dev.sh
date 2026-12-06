#!/usr/bin/env sh
# Serve this static app locally. No install, no keys, no build step.
# Service workers need localhost or HTTPS, so use http://127.0.0.1 or http://localhost.
set -e
cd "$(dirname "$0")"
PORT="${PORT:-5350}"
echo "Open http://127.0.0.1:$PORT"
if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
else
  exec npx --yes serve -l "$PORT" .
fi
