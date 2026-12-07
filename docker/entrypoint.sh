#!/usr/bin/env bash
# Starts PostgreSQL, runs migrations, then the app and Caddy.
# All state lives under /data:
#   /data/db              PostgreSQL data (back this up)
#   /data/media           uploaded files (back this up)
#   /data/site            generated public website (can be rebuilt)
#   /data/site-templates  optional template overrides
#   /data/caddy           HTTPS certificates
#   /data/secrets         generated secrets (back this up)
#   /data/backups         nightly, manual and before upgrade/restore backups
set -euo pipefail

DATA="${DATA_DIR:-/data}"
SOCK=/run/postgresql
log() { echo "[collection-mgr] $*"; }

mkdir -p "$DATA"/{db,media,site,site-templates,caddy,secrets,backups} "$SOCK"
chown postgres:postgres "$DATA/db" "$SOCK"
chmod 700 "$DATA/db" "$DATA/secrets"
chown -R cml:cml "$DATA/media" "$DATA/site" "$DATA/site-templates" "$DATA/caddy"
chown cml:cml "$DATA/backups"

# --- Secrets: use the environment if given, otherwise generate once and keep.
secret() { # name env_var
	local file="$DATA/secrets/$1"
	if [ -n "${!2:-}" ]; then return; fi
	if [ ! -s "$file" ]; then
		node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" > "$file"
		chmod 600 "$file"
	fi
	export "$2"="$(cat "$file")"
}
secret auth_secret BETTER_AUTH_SECRET
secret encryption_key SETTINGS_ENCRYPTION_KEY
secret internal_token INTERNAL_TOKEN

# --- Public address
if [ -z "${ORIGIN:-}" ] && [ -n "${SITE_ADDRESS:-}" ] && [[ "$SITE_ADDRESS" != :* ]] && [[ "$SITE_ADDRESS" != http://* ]]; then
	export ORIGIN="https://${SITE_ADDRESS#https://}"
fi

if [ -z "${ORIGIN:-}" ]; then
	log "ORIGIN is not set, so links are built from each request's address. Set SITE_ADDRESS to your domain, or ORIGIN when another proxy handles HTTPS (see docs/install.md)."
fi

# --- Database
PG_BIN="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"
psql_su() { gosu postgres "$PG_BIN/psql" -h "$SOCK" -U postgres -v ON_ERROR_STOP=1 -tA "$@"; }

if [ -z "${DATABASE_URL:-}" ]; then
	BUNDLED=1
	if [ ! -s "$DATA/db/PG_VERSION" ]; then
		log "Creating the database (first start)"
		gosu postgres "$PG_BIN/initdb" -D "$DATA/db" -U postgres --auth-local=trust --auth-host=reject --encoding=UTF8 --locale=C.UTF-8 >/dev/null
	fi
	# Memory: sized from the container's memory limit (or the machine's memory when there is
	# none), so a bigger container gets a faster database without editing files. Each value can
	# be set in the environment instead; see docs/install.md.
	mem_mb="${PG_MEMORY_MB:-}"
	if [ -z "$mem_mb" ]; then
		limit="$(cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || echo max)"
		host_kb="$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)"
		if [[ "$limit" =~ ^[0-9]+$ ]] && [ "$((limit / 1024))" -lt "$host_kb" ]; then mem_mb=$((limit / 1048576)); else mem_mb=$((host_kb / 1024)); fi
	fi
	clamp() { local v=$1 lo=$2 hi=$3; [ "$v" -lt "$lo" ] && v=$lo; [ "$v" -gt "$hi" ] && v=$hi; echo "$v"; }
	PG_SHARED_BUFFERS="${PG_SHARED_BUFFERS:-$(clamp $((mem_mb / 4)) 128 8192)MB}"
	PG_EFFECTIVE_CACHE_SIZE="${PG_EFFECTIVE_CACHE_SIZE:-$(clamp $((mem_mb * 6 / 10)) 256 49152)MB}"
	PG_WORK_MEM="${PG_WORK_MEM:-16MB}"
	PG_MAINTENANCE_WORK_MEM="${PG_MAINTENANCE_WORK_MEM:-$(clamp $((mem_mb / 32)) 64 1024)MB}"
	PG_RANDOM_PAGE_COST="${PG_RANDOM_PAGE_COST:-4}"
	# JIT compiling costs more than it saves on this app's short queries (10 to 30% slower in testing).
	PG_JIT="${PG_JIT:-off}"
	log "PostgreSQL memory for ${mem_mb} MB: shared_buffers $PG_SHARED_BUFFERS, effective_cache_size $PG_EFFECTIVE_CACHE_SIZE, work_mem $PG_WORK_MEM, maintenance_work_mem $PG_MAINTENANCE_WORK_MEM"
	# Unix socket only: the database is never reachable from outside the container.
	gosu postgres "$PG_BIN/pg_ctl" -D "$DATA/db" -w -t 60 -l "$DATA/db/postgres.log" \
		-o "-c listen_addresses='' -k $SOCK -c shared_buffers=$PG_SHARED_BUFFERS -c effective_cache_size=$PG_EFFECTIVE_CACHE_SIZE -c work_mem=$PG_WORK_MEM -c maintenance_work_mem=$PG_MAINTENANCE_WORK_MEM -c random_page_cost=$PG_RANDOM_PAGE_COST -c jit=$PG_JIT" start >/dev/null
	log "PostgreSQL started"
	psql_su -d postgres -c "SELECT 1 FROM pg_database WHERE datname='collection'" | grep -q 1 \
		|| psql_su -d postgres -c "CREATE DATABASE collection"
	psql_su -d postgres -c "SELECT 1 FROM pg_roles WHERE rolname='cml_app'" | grep -q 1 \
		|| psql_su -d postgres -c "CREATE ROLE cml_app LOGIN"
	export DATABASE_URL="postgres://cml_app@localhost/collection?host=$SOCK"
	MIGRATION_URL="postgres://postgres@localhost/collection?host=$SOCK"
	# Backups read every table, including migration bookkeeping and job queues.
	export BACKUP_DATABASE_URL="$MIGRATION_URL"
	export CML_RESTORE=1
	# A restore asked for in the app (or with cml-restore) runs now, before anything uses the database.
	PG_SOCKET="$SOCK" PG_BIN="$PG_BIN" BACKUP_DIR="$DATA/backups" /usr/local/bin/cml-restore --pending \
		|| log "The restore script stopped with an error; see above."
else
	BUNDLED=0
	MIGRATION_URL="${MIGRATION_DATABASE_URL:-$DATABASE_URL}"
fi

# --- Upgrades: refuse downgrades, back up before migrating to a new version.
VERSION_FILE="$DATA/secrets/app_version"
PREV="$(cat "$VERSION_FILE" 2>/dev/null || true)"
if [ -n "$PREV" ] && [ "$PREV" != "$APP_VERSION" ]; then
	newest="$(printf '%s\n%s\n' "$PREV" "$APP_VERSION" | sort -V | tail -1)"
	if [ "$newest" = "$PREV" ]; then
		log "This data was last used by version $PREV, which is newer than this image ($APP_VERSION). Refusing to start."
		exit 1
	fi
	if [ "$BUNDLED" = 1 ]; then
		backup="$DATA/backups/before-$APP_VERSION-$(date +%Y%m%d-%H%M%S).sql.gz"
		log "Backing up the database before upgrading from $PREV to $APP_VERSION: $backup"
		gosu postgres "$PG_BIN/pg_dump" -h "$SOCK" -U postgres collection | gzip > "$backup"
	fi
fi

log "Running database migrations"
if [ "$BUNDLED" = 1 ]; then
	MIGRATION_DATABASE_URL="$MIGRATION_URL" APP_DB_ROLE=cml_app node /opt/cml/packages/db/src/migrate.ts
else
	MIGRATION_DATABASE_URL="$MIGRATION_URL" node /opt/cml/packages/db/src/migrate.ts
fi
echo "$APP_VERSION" > "$VERSION_FILE"

# --- Setup code: protects a fresh install until the setup wizard is finished.
if [ "$BUNDLED" = 1 ]; then
	done_flag="$(psql_su -d collection -c "SELECT coalesce(value->>'setupComplete','false') FROM setting WHERE key='system'" || true)"
else
	done_flag="unknown"
fi
if [ "$done_flag" != "true" ]; then
	if [ -z "${SETUP_CODE:-}" ]; then
		[ -s "$DATA/secrets/setup_code" ] || node -e "const c=require('crypto');const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<8;i++)s+=a[c.randomInt(a.length)];process.stdout.write(s.slice(0,4)+'-'+s.slice(4))" > "$DATA/secrets/setup_code"
		export SETUP_CODE="$(cat "$DATA/secrets/setup_code")"
	fi
	if [ "$done_flag" = "unknown" ]; then
		log "If setup is not finished yet, the setup code is: $SETUP_CODE"
	else
		log "============================================================"
		log " Finish setup in your browser. Your setup code is: $SETUP_CODE"
		log "============================================================"
	fi
fi

# --- Start the app and Caddy
STOPPING=0
shutdown() {
	[ "$STOPPING" = 1 ] && return
	STOPPING=1
	log "Stopping"
	kill -TERM "${CADDY_PID:-}" "${APP_PID:-}" 2>/dev/null || true
	# Give them a few seconds to finish open requests, then force them.
	( sleep 8; kill -KILL "${CADDY_PID:-}" "${APP_PID:-}" 2>/dev/null ) &
	local watchdog=$!
	wait "${CADDY_PID:-}" "${APP_PID:-}" 2>/dev/null || true
	kill "$watchdog" 2>/dev/null || true
	if [ "$BUNDLED" = 1 ]; then gosu postgres "$PG_BIN/pg_ctl" -D "$DATA/db" -m fast -w stop >/dev/null && log "PostgreSQL stopped cleanly" || true; fi
}
trap 'shutdown; exit 0' TERM INT

cd /opt/cml/collection-mgr
# Caddy adds the address it was reached from to X-Forwarded-For, so the visitor is the last entry
# (depth 1). Behind another proxy on the same server, Caddy is reached from that proxy, so the
# visitor is one entry further back: set XFF_DEPTH=2 (docs/install.md, Behind an existing proxy).
XFF_DEPTH="${XFF_DEPTH:-1}"
gosu cml env HOST=127.0.0.1 PORT="$PORT" PROTOCOL_HEADER=x-forwarded-proto HOST_HEADER=x-forwarded-host ADDRESS_HEADER=x-forwarded-for XFF_DEPTH="$XFF_DEPTH" \
	BODY_SIZE_LIMIT="${BODY_SIZE_LIMIT:-512M}" SHUTDOWN_TIMEOUT=5 node build &
APP_PID=$!

export SITE_ADDRESS="${SITE_ADDRESS:-:80}"
# Caddy runs as the cml user when the container lets ordinary users open ports 80 and 443
# (Docker does by default), so a fault in it cannot reach root (security review L5, the Team).
port_floor="$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start 2>/dev/null || echo 1024)"
if [ "${CADDY_AS_ROOT:-0}" != 1 ] && [ "$port_floor" -le 80 ]; then
	gosu cml env HOME=/data/caddy XDG_CONFIG_HOME=/data/caddy/config XDG_DATA_HOME=/data/caddy/data \
		caddy run --config /opt/cml/docker/Caddyfile --adapter caddyfile &
else
	log "Caddy runs as root because this system does not let ordinary users open port 80."
	caddy run --config /opt/cml/docker/Caddyfile --adapter caddyfile &
fi
CADDY_PID=$!
log "Started (address: $SITE_ADDRESS)"

# If either process stops, stop everything so Docker can restart the container.
set +e
wait -n "$APP_PID" "$CADDY_PID"
status=$?
if [ "$STOPPING" = 0 ] && [ -f "$DATA/backups/restore-request.json" ]; then
	log "Restarting to restore a backup"
	shutdown
	# Start again as if new: drop the database addresses this script set itself, so the
	# bundled PostgreSQL is started again and the restore runs before anything else.
	if [ "$BUNDLED" = 1 ]; then exec env -u DATABASE_URL -u BACKUP_DATABASE_URL -u CML_RESTORE "$0" "$@"; fi
	exec "$0" "$@"
fi
log "A process exited (status $status)"
shutdown
exit "$status"
