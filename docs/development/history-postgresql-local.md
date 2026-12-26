# GEN-131 · PostgreSQL local para el historial

El paquete `@vendrill/history-db` sirve a la infraestructura de historial descrita en el [ADR 0002](../adr/0002-historial-postgresql-drizzle.md). Se instala desde el lockfile raíz con Node 24.22.3 y pnpm 10.28.2. La base de referencia es PostgreSQL 17.10. Usa una base desechable y datos sintéticos.

## Instalación, actualización y pruebas

```sh
pnpm install --frozen-lockfile
pnpm --filter @vendrill/history-db test:postgres
```

La prueba arranca PostgreSQL en Docker con un digest fijado, datos temporales, puerto efímero publicado en `127.0.0.1` y una contraseña aleatoria de proceso. Docker descarga la imagen oficial si falta. El contenedor se descarta al terminar. GitHub Actions ejecuta este comando además de `pnpm verify`.

Para aplicar las migraciones a tu base local de desarrollo, copia [el ejemplo de entorno](../../packages/history-db/.env.example) a `packages/history-db/.env` y rellena `HISTORY_DATABASE_URL` con el usuario, contraseña local, puerto y nombre de la base. El destino admite `postgresql://` o `postgres://` con dirección numérica `127.0.0.1` o `[::1]`. Codifica caracteres reservados de usuario y contraseña al formar la URL. El archivo `.env` está excluido de Git.

```sh
pnpm --filter @vendrill/history-db db:migrate
```

Ejecuta un migrador a la vez con permisos para crear los esquemas y cambiar sus tablas. En una instalación limpia, Drizzle crea el historial y registra cada migración en `call_history_migrations.__drizzle_migrations`. Sobre una base existente aplica las migraciones pendientes en orden y dentro de una transacción de DDL. Volver a ejecutar el comando omite las entradas aplicadas. Conserva el SQL, el diario y los snapshots publicados. Para una evolución futura genera una migración nueva, revisa su SQL y prueba la actualización con filas precargadas.

```sh
pnpm --filter @vendrill/history-db db:generate --name cambio_aditivo
```

La API offline sigue usando memoria. La integración con un repositorio, la autenticación y el aprovisionamiento de un rol de aplicación pertenecen a entregas posteriores. El entorno de prueba crea su rol temporal dentro del clúster efímero. Esta entrega no requiere Supabase ni otra cuenta.

## Copia y restauración en local

Estos comandos usan el cliente `psql`, `pg_dump` y `pg_restore` de PostgreSQL 17. Ejecuta sobre tu base local con datos sintéticos. Define `PGHOST`, `PGPORT` y `PGUSER` para el clúster local. Introduce la contraseña en el mecanismo interactivo del cliente o configura un archivo `PGPASSFILE` local con permisos restringidos.

```sh
umask 077
pg_dump --format=custom --schema=call_history --schema=call_history_migrations \
  --file=history-local.dump vendrill_history
createdb vendrill_history_restore
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges \
  --dbname=vendrill_history_restore history-local.dump
```

El usuario de copia necesita poder leer el historial completo pese a RLS. La restauración se hace en una base vacía, con un usuario local autorizado a reconstruir los esquemas. El archivo conserva datos, constraints, índices, políticas y el diario. Se restauran por separado los grants y roles cuando se ejercite un despliegue que los utilice. Conserva el volcado fuera del checkout con permisos restringidos. El texto de los turnos puede formar parte del volcado.

Compara recuentos, UUID, sesiones, turnos y eventos sintéticos entre origen y destino, y verifica las políticas y el diario. Después apunta `HISTORY_DATABASE_URL` temporalmente a la copia, ejecuta `db:migrate` y comprueba que omite las entradas ya aplicadas. Ante un fallo de migración, comprueba el estado del diario antes de reintentar. Para recuperar un estado anterior, restaura la copia en otra base y valida el resultado antes de cambiar el destino de la aplicación.
