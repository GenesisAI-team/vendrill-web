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
