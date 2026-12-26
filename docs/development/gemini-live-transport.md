# GEN-129 · Transporte WebSocket Gemini Live

`/voice/offline/v2` usa el simulador por defecto. El proceso de API puede seleccionar Gemini para esa ruta con `VOICE_STREAM_BACKEND=gemini-live`. La conexión se abre al recibir `start` y pertenece a esa llamada. Se conserva el contrato de [WebSocket v2](offline-voice-websocket.md), incluido el PCM de 16 kHz, la secuencia de comandos y los límites. Las rutas REST y la ruta WebSocket v1 siguen usando sus implementaciones locales.

## Protocolo fijado

- Modelo `models/gemini-4-live`, API de Gemini Developer `v1beta`, método `BidiGenerateContent`. Se abre un WebSocket TLS con el host y la ruta fijados en el servidor. `ws@8.23.4`, versión ya fijada por el plugin Fastify, se declara también como dependencia directa. Los tipos siguen fijados en `8.18.2`. [Modelo oficial](https://aistudio.google.com/docs/models/gemini-4-live) · [Referencia WebSocket](https://aistudio.google.com/api-reference/live/bidi-generate-content).
- La API autentica el upgrade con el parámetro `key`, según el cliente oficial de Google. Solo el proceso de servidor lee `GEMINI_API_KEY`; la solicitud usa TLS verificado, con redirecciones desactivadas. El cliente de Vendrill nunca recibe la URL aguas arriba. Evita el trazado HTTP/TLS y la captura de URLs de upgrade en el entorno de activación. [Cliente oficial de Google](https://github.com/googleapis/js-genai/blob/main/src/live.ts).
- `setup` es el primer mensaje. El servidor espera `setupComplete` durante un máximo de cinco segundos, incluido el upgrade. Envía `activityStart`, fragmentos `audio/pcm;rate=16000` y `activityEnd` con detección automática de actividad desactivada. El primer fragmento abre la actividad remota. Un turno sin fragmentos completa localmente. La recepción admite mensajes JSON en tramas de texto o binarias. [Capacidades de Live](https://aistudio.google.com/docs/live-api/capabilities) · [Referencia de mensajes](https://aistudio.google.com/api-reference/live).
- La salida PCM de Gemini es mono de 24 kHz. El adaptador promedia las muestras según su duración para emitir PCM de 16 kHz en fragmentos de 4096 bytes como máximo. Conserva la fase de conversión entre fragmentos y descarta la fracción de muestra restante al acabar o interrumpir un turno. La salida sigue limitada a 128 KiB y 256 fragmentos por turno, al igual que la entrada v2.
- `serverContent.interrupted` descarta PCM en espera y el cliente recibe `interrupted`. El comando v2 `interrupt` descarta la reproducción local según el contrato del puerto y espera `turnComplete`; no cancela la generación aguas arriba. El cliente debe descartar su búfer al recibir el aviso.
- Un rechazo de upgrade, una trama inválida, el vencimiento del setup, un `goAway` o un cierre inesperado se exponen como el error existente `call-failed`. El plazo total de 15 segundos mantiene su error `timeout`. El cierre local libera la sesión y da al WebSocket remoto un segundo para confirmar. Se limita la trama del proveedor y su búfer de envío a 256 KiB. No hay reintentos, reconexión automática, reanudación ni cambio al simulador en caso de fallo.
- Cada mensaje con contadores válidos de `usageMetadata` emite una línea JSON `gemini_live_usage` en stderr. Solo salen enteros no negativos para `promptTokenCount`, `responseTokenCount`, `thoughtsTokenCount`, `cachedContentTokenCount` y `totalTokenCount`, cuando están presentes. Son recuentos del proveedor por mensaje, sin agregarlos ni estimar coste. El canal de uso no recibe PCM, transcripciones, identificadores, URLs ni mensajes de error del proveedor. [Referencia de uso](https://aistudio.google.com/api-reference/live#LiveUsageMetadata).

## Verificación y activación en un entorno aislado

Las pruebas de integración abren dos conexiones locales, cliente → API y API → doble Gemini, con credenciales ficticias y conexiones limitadas a `127.0.0.1`. No requieren una cuenta ni consumen cuota. Con la toolchain fijada por el repositorio:

```sh
env -u GEMINI_API_KEY -u SENTRY_DSN pnpm exec vitest run apps/api/test/voice
env -u GEMINI_API_KEY -u SENTRY_DSN pnpm verify
```

Para una activación posterior autorizada, configura `GEMINI_API_KEY` en el gestor de secretos del proceso, conserva el bind en loopback y autoriza únicamente el destino TLS fijado. Usa audio de prueba en una máquina aislada y deja Sentry desactivado. Inicia el proceso compilado:

```sh
pnpm build
env -u SENTRY_DSN VOICE_STREAM_BACKEND=gemini-live PORT=0 node --no-strip-types apps/api/dist/main.js
```

El uso explícito sin una clave válida o con un selector desconocido falla al arrancar. Para volver al simulador, quita el selector o usa `VOICE_STREAM_BACKEND=simulated` y reinicia. Qwen sigue deshabilitado. La integración con Google, la calidad de voz, el coste real y el comportamiento con credenciales reales quedan pendientes de una validación autorizada.
