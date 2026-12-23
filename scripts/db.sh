#!/usr/bin/env bash
# Local PostgreSQL for IPO STAT. Nothing here drops or resets a database.
#
#   scripts/db.sh up             start the server, create ipostat_v2 if missing, apply pending migrations
#   scripts/db.sh roles          create or update the two runtime logins (after changing their passwords)
#   scripts/db.sh status         server health and row counts
#   scripts/db.sh backup         write backups/<database>-<time>.dump
#   scripts/db.sh verify <dump>  restore a dump into a temporary database, count rows, remove it
#
# Recovery: see docs/PHASE_01_TRACKER.md, "Backup and recovery".
set -euo pipefail
cd "$(dirname "$0")/.."

APP_DB=ipostat_v2
PROFILE=ipostat
export DOCKER_HOST="${DOCKER_HOST:-unix://$HOME/.colima/$PROFILE/docker.sock}"

compose() {
  if docker compose version >/dev/null 2>&1; then docker compose --env-file .env.local "$@"
  else docker-compose --env-file .env.local "$@"; fi
}
# Credentials come from the container's own environment and are never printed.
pg() { compose exec -T postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec "$@" ' sh "$@"; }
sql() { pg sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' sh "$1" "$2"; }

counts() {
  sql "$1" "SELECT 'companies', count(*) FROM ipostat.company
    UNION ALL SELECT 'ipos', count(*) FROM ipostat.ipo
    UNION ALL SELECT 'observations', count(*) FROM ipostat.observation
    UNION ALL SELECT 'documents', count(*) FROM ipostat.official_document
    UNION ALL SELECT 'document files', count(*) FROM ipostat.document_file
    UNION ALL SELECT 'ingestion runs', count(*) FROM ipostat.sync_run
    UNION ALL SELECT 'migrations', count(*) FROM ipostat_meta.schema_migrations"
}

case "${1:-}" in
  up)
    if ! docker info >/dev/null 2>&1; then colima start "$PROFILE"; fi
    compose up -d --wait
    if [ "$(sql postgres "SELECT count(*) FROM pg_database WHERE datname = '$APP_DB'")" = 0 ]; then
      sql postgres "CREATE DATABASE $APP_DB"
      echo "created database $APP_DB"
    fi
    pnpm -s --filter @ipo-stat/api db:migrate
    sql "$APP_DB" "REVOKE ALL ON DATABASE $APP_DB FROM PUBLIC; GRANT CONNECT ON DATABASE $APP_DB TO ipostat_api, ipostat_loader"
    ;;
  roles) pnpm -s --filter @ipo-stat/api db:provision-roles ;;
  status)
    compose ps
    counts "$APP_DB"
    ;;
  backup)
    umask 077
    mkdir -p backups
    out="backups/$APP_DB-$(date +%Y%m%d-%H%M%S).dump"
    pg sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$1"' sh "$APP_DB" > "$out.partial"
    pg pg_restore --list < "$out.partial" > /dev/null
    mv "$out.partial" "$out"
    echo "$out"
    ;;
  verify)
    dump="${2:?usage: scripts/db.sh verify <dump>}"
    tmp="ipostat_verify_$(date +%s)"
    sql postgres "CREATE DATABASE $tmp"
    trap 'sql postgres "DROP DATABASE IF EXISTS $tmp WITH (FORCE)"' EXIT
    pg sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$1"' sh "$tmp" < "$dump"
    counts "$tmp"
    ;;
  *) sed -n '2,11p' "$0"; exit 64 ;;
esac
