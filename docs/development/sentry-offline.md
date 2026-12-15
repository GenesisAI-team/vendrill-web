# GEN-108 · Sentry en memoria

[GEN-108](https://linear.app/genesisnavarra/issue/GEN-108) aplica el [ADR 0001](../adr/0001-limite-del-primer-runtime-http.md) sobre `main` en `b1f6e82d08f4c23af93de0b290c57eb654ce5867`. El arnés usa `@sentry/node` `11.27.0`, fijado en el manifiesto de la API y el lockfile. Fuentes primarias para la versión y el cliente explícito. [Release 11.27.0](https://github.com/getsentry/sentry-javascript/releases/tag/11.27.0) · [Opciones de Node](https://docs.sentry.io/platforms/javascript/guides/node/configuration/options/) · [Código de `NodeClient` 11.27.0](https://github.com/getsentry/sentry-javascript/blob/11.27.0/packages/node/src/sdk/client.ts)

## Composición y datos permitidos en GEN-108

- `apps/api/src/main.ts` compone HTTP con el reportero desactivado y solo importa la factoría y el ciclo de vida. El smoke arranca ese artefacto con valores ficticios de `SENTRY_DSN` y `SENTRY_DEBUG`.
- `apps/api/src/server.ts` devuelve el 500 genérico, programa un único reporte y absorbe las excepciones y los rechazos. Al reportero solo llega `{ kind: 'http_handler_failure' }`.
- `apps/api/src/sentry-offline.ts` crea el cliente de Node exclusivamente para el arnés. Usa un destino fijo en `.invalid`, integraciones vacías e inyección de canales y configuración de OpenTelemetry desactivadas. Omite la inicialización global y cualquier función de captura automática. Entrega al SDK un evento ya preparado, sin enriquecerlo desde el contexto ambiente. El serializador de Sentry pasa el cuerpo a una función en memoria y el adaptador carece de un cliente de red.
- `apps/api/test/sentry-offline.test.ts` comprueba las claves exactas de los tres registros serializados, incluidos los metadatos anidados, y busca marcadores de URL, consulta, cabeceras, credenciales, usuario, IP, texto, prompt, cuerpo y error. Salud, JSON inválido y ruta ausente generan cero llamadas al receptor.

| Parte             | Campos permitidos                                                    | Propósito                                                                 |
| ----------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Cabecera          | `event_id`, `sent_at`, `sdk.name`, `sdk.version`                     | Correlación, hora de serialización y versión del formato emitido.         |
| Cabecera del ítem | `type: "event"`                                                      | Tipo de ítem del protocolo.                                               |
| Evento            | `event_id`, `message: "http_handler_failure"`                        | Vincula el ítem con su cabecera y contiene el único dato funcional.       |
| SDK en el evento  | `name`, `version`, `packages[{ name, version }]`, `integrations: []` | Identifica la implementación que serializó el evento y sus integraciones. |

Una envoltura observada en memoria acredita serialización del SDK. La entrega, la configuración de cuenta y el despliegue quedan fuera del alcance de GEN-108.

## Reproducción y cierre

```sh
node --version
corepack --version
pnpm --version
pnpm install --frozen-lockfile
pnpm exec vitest run apps/api/test/server.test.ts -t 'returns 500 and closes'
pnpm exec vitest run apps/api/test/sentry-offline.test.ts
pnpm verify
git diff --check
```

El RED mantuvo pendiente la promesa del reportero y reprodujo tres fallos por el límite de `1000 ms` de Vitest con el `await` original. En GREEN las variantes de resolución tardía, rechazo tardío y promesa que nunca termina esperan el inicio del reporte y exigen el 500 y el cierre HTTP con la promesa aún pendiente. El arnés de Sentry repite el ejercicio en el receptor de las envolturas y añade la excepción síncrona. Se cede un turno a Node antes de terminar las pruebas de rechazo para que Vitest detecte cualquier rechazo sin gestionar.

El runtime conserva un único `SHUTDOWN_TIMEOUT_MS`, de `5000 ms` por defecto. El smoke de solicitud retenida configura `200 ms` y exige salida con código 1 y liberación del socket dentro de `2000 ms` desde la señal. El proceso normal carece de cliente Sentry y de drenaje de telemetría. Los `25 ms` de limpieza del cliente en la suite pertenecen solo al arnés de Vitest. El caso que nunca resuelve verifica que esa limpieza indica que la envoltura sigue pendiente.

## Resultados en Codex Cloud

- Node `24.22.3`, Corepack `0.36.0` y pnpm `10.28.2`. Instalación congelada y `pnpm verify` con salida 0. El build ESM de conversación y API, el smoke de conversación y los cinco smokes HTTP pasaron.
- TSR `48/48` (`100 %`), con cero omitidas y pendientes. Cobertura V8 de `elapsed-duration.ts` (CORE), `runtime.ts` y `server.ts` (IMPORTANT) del `100 %` en cada métrica. El adaptador Sentry superó el mínimo IMPORTANT en sentencias `88,88 %`, ramas `100 %`, funciones `83,33 %` y líneas `87,50 %`. El analizador de stack vacío que exige la interfaz del cliente quedó sin ejecutar.
- Stryker eliminó `21/21` mutantes en conversación (`100 %`), cero supervivientes, frente al mínimo del `90 %`.
- La suite de Sentry pasó `6/6` con inyección de `EACCES` en las llamadas de salida y la traza registró cero intentos de conexión, envío o bind. Bajo `strace`, los cinco smokes pasaron y las 15 llamadas a `bind` o `connect` apuntaron a `127.0.0.1`.

```sh
strace -f -o /tmp/gen108-sentry.network -e trace=network \
  -e inject=connect,sendto,sendmsg,sendmmsg:error=EACCES \
  pnpm exec vitest run apps/api/test/sentry-offline.test.ts
strace -f -o /tmp/gen108-smoke.network -e trace=network \
  node --no-strip-types apps/api/test/smoke.mjs
```

## GEN-110 · Configuración en pruebas controladas

[GEN-110](https://linear.app/genesisnavarra/issue/GEN-110) conserva la envoltura descrita arriba y el SDK `11.27.0`. El arranque normal y CI dejan `SENTRY_DSN` sin definir. En ese estado el punto de entrada ni siquiera carga el SDK. La comprobación de liveness conserva su contrato con o sin Sentry.

1. Después de la fusión humana, configura `SENTRY_DSN` con la clave de cliente del proyecto existente `vendrill-web-backend`, exclusivamente en el entorno de pruebas no público y solo mediante su canal seguro de secretos. Mantén la variable sin definir en producción y CI. El valor no debe aparecer en Git, argumentos de consola, chats ni logs.
2. Arranca la API con su entrada habitual, `node --no-strip-types apps/api/dist/main.js`. La forma admitida es `https://<clave pública de 32 dígitos hexadecimales>@o<organización>.ingest[.us|.de].sentry.io/<proyecto numérico positivo>`. El código comprueba el formato y destino, sin verificar la pertenencia al proyecto ni hacer una petición de arranque. Un valor vacío, un puerto explícito, credenciales adicionales, variantes con rutas intermedias, consultas o fragmentos, y destinos ajenos al SaaS impiden el arranque con `API startup failed`. Comprueba el valor en el canal seguro sin imprimirlo. [Formato de DSN de Sentry](https://docs.sentry.io/api/projects/resolve-a-dsn-to-its-project/) · [Dominios oficiales de ingestión](https://sentry.io/changelog/ingestion-ip-addresses-are-changing/)
3. Para desactivar Sentry, retira `SENTRY_DSN` del entorno de ese proceso y reinícialo. Dejar la variable vacía se trata como un error de configuración.

El backend solo intenta enviar un evento fijo `http_handler_failure` por 500, después de iniciar la respuesta. Salud, 400 y 404 generan cero eventos. La envoltura no incluye URL, cuerpos, cabeceras, stack, usuario, IP extraída de la petición, audio, transcripciones, prompts ni configuración. Sentry puede ver la dirección de red de salida del backend como receptor HTTPS. El cliente aislado no instala captura automática, trazas ni replay. La clave pública del DSN se usa en la autenticación del protocolo de ingestión y queda fuera de la envoltura y los logs.

El transporte usa HTTPS con verificación TLS y sin redirecciones ni proxy de aplicación. El SDK mantiene un máximo de ocho envíos pendientes. Cada petición HTTPS tiene un límite de un segundo. Al empezar el cierre se abre una ventana de hasta 100 ms o la mitad de `SHUTDOWN_TIMEOUT_MS`, lo que sea menor. Terminado el drenaje HTTP, la telemetría puede usar el tiempo restante de esa ventana antes de cancelar los envíos pendientes. Los fallos de red, los límites de Sentry y el cierre pueden descartar eventos. La respuesta HTTP no espera la entrega.

La suite offline usa transportes inyectados y un doble de HTTPS. El smoke del JavaScript compilado cubre el arranque sin variable, con un valor inválido y con un valor sintético de forma válida. La comprobación posterior al merge requiere un único 500 sintético en el entorno privado mediante un arnés controlado, sin añadir una ruta de diagnóstico. Verifica en Sentry que el proyecto previsto recibió un solo evento, inspecciona que carezca de datos de clientes y registra esa evidencia operativa aparte de CI.
