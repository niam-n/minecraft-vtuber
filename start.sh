#!/usr/bin/env bash
# Linux launcher, the same as start.bat on Windows: installs or updates the libraries, starts the
# local server and opens the control page in its own Chrome, Chromium or Edge window.
# Run it from a terminal: ./start.sh   (another port: PORT=9000 ./start.sh)
cd "$(dirname -- "$0")" || exit 1

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js isn't installed. Install version 18 or newer: https://nodejs.org/"
  exit 1
fi
if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)'; then
  echo "Node.js $(node --version) is too old. Install version 18 or newer: https://nodejs.org/"
  exit 1
fi

# Installs or updates libraries (quick when nothing changed).
if ! npm install --no-audit --no-fund --loglevel=error; then
  echo
  echo "npm install failed. Is Node.js installed? https://nodejs.org/"
  exit 1
fi

export PORT="${PORT:-8417}"
URL="http://localhost:$PORT"

# The first Chromium-based browser found. Its window keeps running at full speed when it's covered,
# e.g. by a fullscreen game: the flags stop the browser from throttling or pausing a window it
# thinks is hidden. They only take effect in a separate browser profile (data/browser), so it gets
# its own window and process.
BROWSER=""
for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable; do
  if command -v "$b" >/dev/null 2>&1; then BROWSER="$b"; break; fi
done

open_page() {
  # Wait until the server answers (up to 15 s), so the page doesn't open on an error.
  for _ in $(seq 60); do
    (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null && break
    sleep 0.25
  done
  if [ -n "$BROWSER" ]; then
    # setsid: the window stays open when Ctrl+C stops the server, like on Windows.
    setsid "$BROWSER" "$URL" --user-data-dir="$PWD/data/browser" --no-first-run --no-default-browser-check \
      --disable-backgrounding-occluded-windows --disable-renderer-backgrounding \
      --disable-background-timer-throttling --autoplay-policy=no-user-gesture-required \
      >/dev/null 2>&1 &
  else
    echo "Chrome, Chromium or Edge not found: opening $URL in your default browser."
    xdg-open "$URL" >/dev/null 2>&1 || echo "Open $URL in Chrome or Edge."
  fi
}

open_page &
exec node server.js
