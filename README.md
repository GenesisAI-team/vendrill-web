# VENDRILL WEB

Simulador de llamadas comerciales. La base de H2 incluye el cálculo de la duración de una llamada simulada finalizada y un proceso HTTP local.

## Duración transcurrida

`elapsedDurationMs(startMs, endMs)`, en `packages/conversation`, recibe dos marcas de tiempo de la misma referencia, en milisegundos. Ambas deben ser números enteros seguros y no negativos. Devuelve exactamente `endMs - startMs` en milisegundos, incluido cero cuando coinciden. Rechaza con `RangeError` las entradas inválidas y el fin anterior al inicio. No convierte cadenas, redondea valores ni completa marcas ausentes.

La duración incluye los silencios. La duración útil, el tiempo de habla, la puntuación y el coste son métricas independientes. El cálculo puro carece de reloj, E/S y dependencias de runtime.

## Compilación y consumo

`pnpm build` limpia y regenera `packages/conversation/dist/` con JavaScript ESM y declaraciones TypeScript. El paquete privado `@vendrill/conversation` expone ambos archivos mediante su export raíz. Las pruebas quedan fuera del build y `dist/` queda fuera de Git.

```js
import { elapsedDurationMs } from '@vendrill/conversation';

elapsedDurationMs(1_000, 2_250); // 1250
```

`pnpm smoke:conversation` comprueba el contrato desde Node mediante el import por nombre dentro del paquete, con el soporte nativo de TypeScript desactivado. Requiere haber ejecutado `pnpm build` y falla si falta el JavaScript compilado.

## Historial de llamadas offline

El módulo de conversación permite registrar una sesión ficticia y consultar sus turnos desde un adaptador en memoria. El [contrato de GEN-115](docs/development/call-history-offline.md) describe el punto de entrada, las repeticiones y los límites de este primer corte.

El [runbook de PostgreSQL local](docs/development/history-postgresql-local.md) describe el esquema de historial, las migraciones de Drizzle y las pruebas con un clúster efímero.

## Runtime HTTP local

`pnpm build` también genera el ejecutable ESM `apps/api/dist/main.js`. Tras compilar, arráncalo con `node --no-strip-types apps/api/dist/main.js`. Escucha en `127.0.0.1` y usa el puerto `3000` por defecto. `PORT=0` pide un puerto efímero. El proceso anuncia la dirección asignada por stdout y `GET /health/live` devuelve `200` con `{"status":"ok"}`.

La API local también permite iniciar, consultar y cerrar sesiones sintéticas. El [contrato HTTP de GEN-122](docs/development/offline-sessions-http.md) recoge las rutas y un ejemplo en loopback.

El runtime también admite un turno PCM sintético por conexión en `/voice/offline/v1`. El [contrato WebSocket de GEN-127](docs/development/offline-voice-websocket.md) incluye los mensajes, los límites y un cliente de ejemplo local.

La ruta multiturno también admite un [transporte Gemini Live optativo](docs/development/gemini-live-transport.md). Por defecto, ambas rutas WebSocket usan audio simulado.

Para verificar el proceso sin dejarlo en ejecución, usa `pnpm smoke:api`. El [registro de GEN-107](docs/development/runtime-http-offline.md) describe el cierre, las comprobaciones en loopback y el límite offline de observabilidad.

Sentry está apagado por defecto. La [guía de Sentry para pruebas controladas](docs/development/sentry-offline.md#gen-110--configuración-en-pruebas-controladas) documenta `SENTRY_DSN`, la envoltura permitida y la validación offline.

## Preparación local

Usa pnpm como único gestor y conserva `pnpm-lock.yaml` como único lockfile. Desde la raíz del repositorio, comprueba que `node --version` devuelve `v24.22.3` (según `.node-version`) y que `corepack --version` funciona. Corepack selecciona pnpm 10.28.2 mediante `packageManager` en `package.json`.

Antes de habilitar pnpm, comprueba qué ejecutable resolverá la terminal con `command -v pnpm` (en PowerShell, `Get-Command pnpm -All`). La habilitación puede reemplazar shims junto a Corepack y otra instalación anterior en el PATH puede tener precedencia. Si falta Corepack, registra el bloqueo y solicita un entorno con la versión fijada de Node y Corepack disponible. Si hay un conflicto, revisa las rutas con el responsable del entorno antes de cambiar los shims o el PATH.

Cuando sea necesario, habilita los shims manualmente una sola vez:

```sh
corepack enable pnpm
```

Vuelve a comprobar la ruta del ejecutable y confirma con `pnpm --version` que devuelve `10.28.2`. Si la ruta apunta a otra instalación, la versión difiere o faltan permisos, detente y comunica las rutas, las versiones y el error. Evita elevar privilegios o instalar herramientas globales.

## Desarrollo y verificación

```sh
pnpm install
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm smoke:conversation
pnpm smoke:api
pnpm mutate
```

Usa `pnpm verify` para ejecutar lint, formato, typecheck, tests con cobertura y TSR, build de ambos paquetes, sus smokes en Node y mutación. `pnpm check` ejecuta typecheck y tests con cobertura y TSR. En un checkout limpio usa `pnpm install --frozen-lockfile` para exigir el lockfile versionado. Antes de la revisión, comprueba el diff con `git diff --check origin/main...HEAD`.

`pnpm lint` aplica las reglas recomendadas de ESLint y typescript-eslint al código JS/TS de `apps/`, `packages/`, `scripts/` y la configuración ejecutable de la raíz. Falla también si hay avisos. `pnpm format:check` comprueba con Prettier esos archivos y la configuración JSON/YAML seleccionada, los workflows, este README y Markdown en `docs/`. Ambos controles comprueban sin modificar archivos.

Se excluyen las dependencias, la cobertura, los informes de mutación y las salidas `build/`, `dist/` y `.stryker-tmp/`. Prettier omite también `pnpm-lock.yaml`, que genera pnpm y valida la instalación congelada. Al añadir nuevos tipos de archivo o directorios fuera de los patrones, revisa el alcance de los scripts. Si falla el formato, puedes ejecutar `pnpm exec prettier --write <archivo>` y revisar el diff antes de repetir la comprobación.

## Codex Cloud y GitHub Actions

En un entorno aislado de Codex Cloud, realiza primero las comprobaciones locales de Node, Corepack y resolución del ejecutable. Habilita los shims como paso explícito de preparación y verifica la versión antes de instalar:

```sh
corepack enable pnpm
pnpm --version
pnpm install --frozen-lockfile
pnpm verify
```

En GitHub Actions, `actions/setup-node` carga `.node-version` y `pnpm/action-setup` lee `packageManager`. Antes de la instalación congelada y `pnpm verify`, el workflow ejecuta dos controles:

- Gitleaks, con versión y SHA-256 fijados, escanea los commits exclusivos de la PR, incluidos cambios retirados en commits posteriores. Usa las reglas integradas y publica solo el estado del escaneo, sin coincidencias ni informes. El alcance termina en el rango de la PR.
- `pnpm audit` consulta el registro oficial de npm con el lockfile del workspace, incluidas dependencias directas, transitivas, de desarrollo y opcionales. Usa pnpm 11.25.0 con SHA-256 fijado porque npm retiró el endpoint de auditoría de pnpm 10. El pnpm fijado por el proyecto sigue a cargo de la instalación y `pnpm verify`. La auditoría bloquea avisos conocidos de severidad alta o crítica y errores de la consulta, y CI publica solo el estado.

Vitest comprueba datos sintéticos. El TSR es la proporción de pruebas aprobadas sobre las ejecutadas (aprobadas y fallidas) y debe llegar al 100 %. Se exige al menos una prueba ejecutada y cero pruebas sin ejecutar, incluidas las omitidas y pendientes. La cobertura mínima por archivo de producción en `packages/conversation/src` es del 100 % en líneas, sentencias, funciones y ramas. Stryker muta ese mismo directorio con un umbral del 90 %. Los resultados quedan en los logs de GitHub Actions y, al ejecutar los comandos, en `coverage/` y `reports/mutation/`.
