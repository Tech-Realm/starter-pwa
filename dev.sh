#!/usr/bin/env sh
# Serve this static site locally. No install, no keys.
# PORT defaults to 5173. Uses python3 if present, else npx serve.
set -e
cd "$(dirname "$0")"
PORT="${PORT:-5173}"
echo "Open http://127.0.0.1:$PORT"
if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
else
  exec npx --yes serve -l "$PORT" .
fi
