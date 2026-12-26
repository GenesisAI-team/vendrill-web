#!/usr/bin/env bash
set -euo pipefail

image=postgres@sha256:9b18b78397054fce88a9552e9d5a3ad5bb7fd258c5b3cc1c5028e46373d6ea8f
export POSTGRES_PASSWORD
POSTGRES_PASSWORD="$(node -p "require('node:crypto').randomBytes(24).toString('hex')")"
container="$(docker run --detach --rm --tmpfs /var/lib/postgresql/data \
  --publish 127.0.0.1::5432 --env POSTGRES_PASSWORD "$image" -c timezone=UTC)"
trap 'docker stop "$container" >/dev/null || true' EXIT
address="$(docker port "$container" 5432/tcp)"
export HISTORY_DATABASE_URL="postgresql://postgres:${POSTGRES_PASSWORD}@${address}/postgres"
unset POSTGRES_PASSWORD
for ((attempt = 0; attempt < 30; attempt++)); do
  if docker exec "$container" pg_isready -q -h 127.0.0.1; then
    break
  fi
  sleep 1
done
if ((attempt == 30)); then
  printf 'El PostgreSQL efímero no arrancó a tiempo.\n' >&2
  exit 1
fi

node --test test/migrations.test.ts

docker exec "$container" createdb -U postgres gen131_restore
docker exec "$container" pg_dump -U postgres --format=custom \
  --schema=call_history --schema=call_history_migrations postgres |
  docker exec -i "$container" pg_restore -U postgres --exit-on-error --single-transaction \
    --no-owner --no-privileges --dbname=gen131_restore
# Exclude pg_dump's random guards from the comparison of the two disposable databases.
strip_dump_guards() {
  sed '/^\\restrict /d; /^\\unrestrict /d'
}
source_state="$(docker exec "$container" pg_dump -U postgres --schema=call_history \
  --schema=call_history_migrations --no-owner --no-privileges postgres | strip_dump_guards)"
restored_state="$(docker exec "$container" pg_dump -U postgres --schema=call_history \
  --schema=call_history_migrations --no-owner --no-privileges gen131_restore | strip_dump_guards)"
if [[ "$restored_state" != "$source_state" ]]; then
  printf 'El esquema restaurado, sus filas o el diario difieren del origen.\n' >&2
  exit 1
fi
printf 'Copia y restauración verificadas en PostgreSQL local.\n'
