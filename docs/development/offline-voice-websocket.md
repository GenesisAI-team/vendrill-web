# GEN-127 · Voz simulada por WebSocket v1

La ruta `ws://127.0.0.1:<puerto>/voice/offline/v1` usa el mismo proceso Fastify que las [sesiones HTTP](offline-sessions-http.md) y health. La versión está en la ruta y el handshake usa WebSocket estándar. El runtime conserva el puerto habitual (`PORT=0` selecciona uno efímero). El modo de esta ruta es simulado de forma fija y su estado vive en la conexión. Un GET HTTP ordinario a la ruta de voz devuelve el 404 habitual.

## Un turno por conexión

Los comandos son mensajes completos de texto UTF-8. Escribe cada comando exactamente como aparece, en minúsculas y sin espacios añadidos. Los eventos son mensajes de texto JSON. El audio en ambas direcciones va en mensajes binarios, con muestras PCM mono de 16 bits con signo y orden little-endian, a 16 kHz, sin cabecera.

| Dirección          | Mensaje                       | Cuándo                                                                                        |
| ------------------ | ----------------------------- | --------------------------------------------------------------------------------------------- |
| Cliente → servidor | Texto `start`                 | Primer comando de inicio.                                                                     |
| Servidor → cliente | `{"type":"ready"}`            | Confirma el inicio del protocolo. El proveedor se abre al recibir el fin de turno.            |
| Cliente → servidor | Un mensaje binario PCM        | Después de `start`. Entre 2 y 4096 bytes y longitud par.                                      |
| Cliente → servidor | Texto `end-turn`              | Después del PCM. Ejecuta `runOfflineVoiceCall` una vez.                                       |
| Servidor → cliente | Mensaje binario PCM           | Audio del proveedor antes del fin del turno. El simulador devuelve el mismo PCM sintético.    |
| Servidor → cliente | `{"type":"interrupted"}`      | Si el puerto comunica una interrupción. El cliente descarta el audio pendiente de reproducir. |
| Servidor → cliente | `{"type":"turn-complete"}`    | Fin del turno. Le sigue el cierre WebSocket con código `1000` y motivo `completed`.           |
| Cliente → servidor | Texto `close`                 | Cierra con código `1000` y motivo `cancelled`. También se puede cerrar el propio socket.      |
| Servidor → cliente | `{"type":"error","code":"…"}` | Error terminal. El cierre usa el valor de `code` como motivo.                                 |

Los códigos de error de aplicación son `invalid-message` para comandos desconocidos o PCM inválido, `invalid-sequence` para mensajes válidos fuera de orden, `timeout` para una sesión que agota su plazo y `call-failed` para un fallo interno. Los tres primeros cierran con `1008` y el último con `1011`. Una desconexión del cliente cancela la ejecución y libera la sesión del puerto. Durante el cierre del servidor se terminan las conexiones activas y se cancela su trabajo.

El límite es de 4096 bytes por mensaje entrante, incluido uno fragmentado a nivel WebSocket. El transporte rechaza un mensaje que supera ese límite con `1009`, sin un error JSON. Se desactiva la compresión y el plazo total es de 15 segundos desde el upgrade. El servidor espera hasta un segundo la confirmación de un cierre WebSocket que inicia. El cliente puede enviar inicio, PCM y fin de turno consecutivos en ese orden. Un PCM de 4096 bytes representa 128 ms de entrada. El contrato permite avisos de interrupción desde el puerto durante ese único turno.

## Ejemplo en loopback

Compila con `pnpm build` y arranca con `node --no-strip-types apps/api/dist/main.js` con Sentry apagado. A continuación ejecuta este cliente Node 24, usando el puerto que el proceso anuncia.

```sh
node --input-type=module <<'JS'
const socket = new WebSocket('ws://127.0.0.1:3000/voice/offline/v1');
socket.binaryType = 'arraybuffer';
socket.onmessage = ({ data }) => {
  console.log(typeof data === 'string' ? data : [...new Uint8Array(data)]);
};
socket.onclose = ({ code, reason }) => console.log(code, reason);
socket.onopen = () => {
  socket.send('start');
  socket.send(Uint8Array.of(0x10, 0x00, 0xf0, 0xff));
  socket.send('end-turn');
};
JS
```

El adaptador WebSocket convierte los mensajes al contrato del [caso de uso de voz](offline-voice-call.md), que abre y cierra su sesión a través de `RealtimeVoiceProvider`. La composición de Fastify usa el simulador en memoria. Fastify 5 integra el servidor WebSocket mediante `@fastify/websocket@11.3.8`. El build usa `@types/ws@8.18.2`, y el lockfile fija `ws@8.23.4`.

Esta ruta es para PCM sintético local. La prueba de proceso compilado y las pruebas Fastify sobre sockets reales se ejecutan mediante `pnpm verify`. La implementación abre una sesión por turno aceptado y descarta su audio al finalizar. La captura y reproducción en dispositivos, los turnos múltiples, el control de interrupción desde el cliente, la autenticación para exposición externa y la integración con proveedores corresponden a otros alcances.

## GEN-128 · Varios turnos por WebSocket v2

La ruta `ws://127.0.0.1:<puerto>/voice/offline/v2` usa el mismo handshake que v1. V1 mantiene su cierre automático tras un único turno. El inicio de v2 adquiere una sola `VoiceSession` para la conexión. Un consumidor espera la disponibilidad de esa sesión y mantiene la lectura durante todos los turnos.

| Dirección          | Mensaje                    | Contrato                                                                                      |
| ------------------ | -------------------------- | --------------------------------------------------------------------------------------------- |
| Cliente → servidor | Texto `start`              | Abre la llamada. Enviar una sola vez.                                                         |
| Servidor → cliente | `{"type":"ready"}`         | La sesión está lista. Esperar este evento antes del primer turno.                             |
| Cliente → servidor | Texto `start-turn`         | Abre la entrada de un turno. Esperar `turn-complete` del turno anterior.                      |
| Cliente → servidor | Binario PCM                | De cero a varios fragmentos por turno, en el formato de v1 y en orden de envío.               |
| Cliente → servidor | Texto `end-turn`           | Termina la entrada. Un turno sin fragmentos representa silencio y también completa.           |
| Servidor → cliente | Binario PCM                | El proveedor simulado devuelve cada fragmento en orden una vez terminada la entrada.          |
| Cliente → servidor | Texto `interrupt`          | Interrumpe el turno activo. Durante la entrada también la da por terminada.                   |
| Servidor → cliente | `{"type":"interrupted"}`   | Descarta PCM pendiente en el cliente y suprime entregas posteriores del turno en el servidor. |
| Servidor → cliente | `{"type":"turn-complete"}` | Cierra el turno, incluido uno interrumpido, y permite iniciar el siguiente.                   |
| Cliente → servidor | Texto `close`              | Cuelga la llamada. Cierre WebSocket `1000` con motivo `cancelled`.                            |

El cliente puede enviar `start-turn`, sus fragmentos PCM y `end-turn` consecutivamente. Un PCM binario tiene entre 2 y 4096 bytes y longitud par. Cada turno acepta como máximo 256 fragmentos y 128 KiB en cada dirección. El límite de entrada se aplica antes de pasar el fragmento al puerto. V2 cierra con `invalid-sequence` si la entrada excede el límite. Un exceso en la salida produce `call-failed`. El transporte conserva el máximo de 4096 bytes por mensaje y rechaza mensajes mayores con `1009`. Los demás códigos, el plazo total de 15 segundos desde el upgrade y el segundo para confirmar el cierre se comparten con v1. Las conexiones mantienen su estado por separado y el cierre del servidor cancela las activas.

El runtime pasa los fragmentos de entrada al puerto sin una cola propia. El simulador conserva una copia acotada del turno para devolverla después del fin de entrada y la libera al drenar o cerrar. En salida, el consumidor espera el callback de envío del socket antes de pedir el siguiente evento PCM al puerto. Ese callback indica entrega al transporte. El protocolo carece de confirmación de reproducción. Tras una interrupción puede haber audio ya en tránsito o en el búfer del cliente, que debe descartarlo cuando reciba el aviso. El puerto actual carece de un comando de interrupción de salida, así que el runtime suprime la entrega restante y espera el fin del turno para conservar la misma sesión.

El arnés local usa Node 24, datos sintéticos y loopback. `pnpm build && pnpm smoke:api` arranca el ejecutable compilado en puerto efímero, intercambia dos turnos fragmentados en un solo socket, comprueba los eventos y cierra proceso y socket. `pnpm exec vitest run apps/api/test/voice` añade concurrencia, silencio, interrupción, timeout, fallos y liberación de sesiones. El caso por defecto usa el simulador y funciona sin configuración adicional. El [transporte opcional de GEN-129](gemini-live-transport.md) conserva este contrato. La reproducción, la captura en dispositivos, la exposición externa y la transcripción quedan fuera de este piloto.
