#!/usr/bin/env bash
# Puts the demo back to its saved starting point (the golden copy made by save-golden.sh).
# Run as root from cron, for example nightly. The demo is offline for about a minute.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

if [ ! -d golden/db ]; then
	echo "No golden copy yet. Set the demo up, then run save-golden.sh." >&2
	exit 1
fi

docker compose stop
# Exact copy of the starting point: anything visitors added, changed or uploaded is gone.
rsync -a --delete golden/ data/
docker compose up -d
echo "Demo reset at $(date -u +%FT%TZ)"
