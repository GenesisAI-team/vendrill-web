# GEN-107 · Runtime HTTP offline

[GEN-107](https://linear.app/genesisnavarra/issue/GEN-107) aplica el [ADR 0001](../adr/0001-limite-del-primer-runtime-http.md) sobre `main` en `272f8625a95cb4f3363a386f131ca546110c8270`. Codex Cloud ejecutó Node `24.22.3`, Corepack `0.36.0` y pnpm `10.28.2`. La instalación congelada y el árbol de producción confirmaron Fastify `5.12.8` y 47 dependencias transitivas distintas por nombre y versión. El build ESM, el contrato y el cierre pasaron en esa combinación.

## Ejecutar y verificar

```sh
node --version
corepack --version
command -v pnpm
pnpm --version
pnpm install --frozen-lockfile
pnpm -r list --depth -1
pnpm --filter @vendrill/api list --prod --depth Infinity
pnpm exec tsc --listFilesOnly
pnpm exec tsc -p apps/api/tsconfig.build.json --listFilesOnly
pnpm verify
git diff --check
```

`pnpm verify` verifica la API y conversación mediante el workflow existente, con `pnpm/action-setup` y el lockfile congelado. Emite `apps/api/dist/main.js`, `runtime.js` y `server.js`, además de `packages/conversation/dist/elapsed-duration.js` y sus declaraciones. `pnpm smoke:api` ejecuta los JavaScript ESM emitidos en procesos hijos con `node --no-strip-types`. Para arrancar el ejecutable directamente en Linux:

```sh
PORT=0 node --no-strip-types apps/api/dist/main.js
```

La dirección se anuncia por stdout al comenzar la escucha. El host está fijado en `127.0.0.1`. `PORT` admite enteros decimales de `0` a `65535` y toma `3000` por defecto. `SHUTDOWN_TIMEOUT_MS` admite de `1` a `30000` ms y toma `5000` por defecto. SIGINT y SIGTERM inician un único cierre. El proceso deja de aceptar conexiones, drena solicitudes en curso y espera los recursos de Fastify. Al superar el plazo sale con código 1 y el sistema libera los sockets restantes.

La factoría configura la presentación HTTP sin arrancar la escucha ni registrar señales. El ejecutable compone la factoría y el ciclo de vida. Liveness es fijo y carece de dependencias de negocio. La ruta que falla existe solo en las pruebas. Su doble en memoria recibe una vez el evento sintético `{ kind: 'http_handler_failure' }`; las pruebas cubren excepciones y rechazos del doble, respuesta 500 genérica y cierre. La composición del ejecutable deja el reportero desactivado. Sentry requiere una tarea de instrumentación revisada según el ADR.

## Evidencia de verificación

| Comprobación  | Resultado en Codex Cloud                                                                                                                                                                                                                                                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TDD           | RED con 16 fallos de 19 pruebas de API, entre ellos liveness ausente, cuerpo 500 con el detalle sintético y cierre sin implementar. GREEN y verificación integrada con 39/39, cero omitidas y cero pendientes.                                                                                                                                              |
| Contrato HTTP | `inject()` comprobó `GET /health/live`, 200, `application/json` y cuerpo exacto `{"status":"ok"}`, 404 y 500 genérico. El smoke confirmó liveness y 404 por HTTP real en el ejecutable.                                                                                                                                                                     |
| Ciclo de vida | Cinco casos de smoke. Escucha efímera, puerto ocupado con código 1 y sin anuncio, SIGINT y SIGTERM en hijos distintos, drenaje de solicitud y cierre de recursos una sola vez, y salida con código 1 al rebasar el plazo. Los casos de cierre comprueban que nuevas conexiones reciben rechazo y el arnés limpia los hijos y el socket que ocupa el puerto. |
| Loopback      | Se repitió el smoke con un guard temporal de libc mediante `LD_PRELOAD` en el padre y los hijos. Bloqueó destinos ajenos a `127.0.0.1` en `connect` y `bind`, y el guard solo permitió sockets IPv4 TCP. Dos controles negativos devolvieron `EACCES`. `strace -f -e trace=network` observó 16 llamadas a `bind` o `connect`, todas a `127.0.0.1`.          |
| Cobertura     | V8 midió 100% en líneas, ramas, funciones y sentencias para `elapsed-duration.ts` (CORE, mínimo 100%) y, por archivo, para `runtime.ts` y `server.ts` (IMPORTANT, mínimo 80%). La entrada declarativa `main.ts` se prueba desde su artefacto emitido y queda fuera de V8.                                                                                   |
| Mutación      | Stryker eliminó 21/21 mutantes del dominio de conversación, 100% (mínimo 90%) y cero supervivientes. Stryker mide el módulo de conversación.                                                                                                                                                                                                                |

### Controles negativos en un clon descartable

Se aplicó el diff de GEN-107 a un clon local del SHA base y se ejecutó `pnpm install --offline --frozen-lockfile`. Cada cambio deliberado se retiró de ese clon después de la comprobación.

| Cambio temporal                                                          | Comando             | Evidencia esperada y observada                                                         |
| ------------------------------------------------------------------------ | ------------------- | -------------------------------------------------------------------------------------- |
| `apps/api/test/gate-probe.test.ts` con una aserción falsa                | `pnpm check`        | Salida 1. Vitest identificó el archivo y la prueba `GEN107_PROBE_VITEST`.              |
| Asignación de string a `number` en archivos temporales de `src` y `test` | `pnpm typecheck`    | Salida 2. `TS2322` en ambos archivos.                                                  |
| Variable sin usar en los mismos directorios                              | `pnpm lint`         | Salida 1. `no-unused-vars` en ambos archivos.                                          |
| Objeto deliberadamente mal formateado en ambos directorios               | `pnpm format:check` | Salida 1. Prettier identificó ambos archivos.                                          |
| Aserción falsa añadida a `apps/api/test/smoke.mjs`                       | `pnpm verify`       | Salida 1 en `smoke:api` tras emitir ambos builds. El flujo se detuvo antes de Stryker. |

El listado del typecheck incluyó los tres archivos de producción y las dos suites TypeScript de la API. La configuración de emisión incluyó los tres archivos de producción. El arnés nativo `.mjs` y su fixture pasan lint y formato, y se ejecutan en el smoke.

El cierre se verificó en Linux. Las señales del smoke requieren semántica POSIX. El espacio de nombres de red mediante `unshare` no estaba disponible en Codex Cloud; el guard de libc y la traza cubren el proceso comprobado en ese host, con alcance de prueba local. En un Linux que habilite espacios de nombres sin privilegios, se puede repetir el smoke en un espacio con solo loopback:

```sh
pnpm build
unshare --user --map-root-user --net sh -c 'ip link set lo up && pnpm smoke:api'
```
