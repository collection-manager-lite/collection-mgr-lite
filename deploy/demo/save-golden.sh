#!/usr/bin/env bash
# Saves the demo as it is now as the starting point that reset-demo.sh goes back to.
# Run as root after setting the demo up, and again whenever you change the starting data
# or move to a new image version. The demo is offline for about a minute.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

docker compose stop
mkdir -p golden
rsync -a --delete data/ golden/
docker compose up -d
echo "Golden copy saved at $(date -u +%FT%TZ)"
