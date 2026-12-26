# Ciclo de voz offline en proceso

[GEN-126](https://linear.app/genesisnavarra/issue/GEN-126) incorpora `runOfflineVoiceCall` a la capa de aplicación de `apps/api`. El punto de composición le pasa un `RealtimeVoiceProvider` de [GEN-114](https://linear.app/genesisnavarra/issue/GEN-114), un fragmento PCM mono de un turno sintético, un único consumidor y, opcionalmente, un `AbortSignal`. Cada ejecución abre su propia sesión, espera `ready` y llama en orden a `startTurn`, `sendAudio` y `endTurn`.

El consumidor recibe `audio`, `interrupted` y `turn-complete` en el orden del puerto. Puede devolver una promesa para que la aplicación espere antes de leer el siguiente evento. La sesión ya descarta el audio que mantiene pendiente al interrumpirse. Al recibir `interrupted`, el consumidor debe descartar lo que ya recibió y aún queda por reproducir. Al cancelar, el runtime debe detener también la reproducción o cualquier entrega que el consumidor ya haya iniciado. Puede asociar el mismo `AbortSignal` a la desconexión o al plazo de la llamada.

`completed` indica que el consumidor procesó `turn-complete`. `cancelled` indica cancelación y `failed` agrupa secuencias rechazadas, cierre prematuro y errores de ejecución, sin causas internas del proveedor. La aplicación invoca el cierre una vez por sesión adquirida. El puerto y su adaptador son responsables de liberar su transporte y despertar las lecturas pendientes. El caso de uso carece de estado compartido, colas propias y almacenamiento de audio.

Las pruebas usan un proveedor doble y el adaptador existente con transporte en memoria. Solo ejercitan un turno sintético. El [runtime WebSocket simulado de GEN-127](offline-voice-websocket.md) compone este caso de uso para un turno sintético en loopback. La captura y reproducción en un dispositivo, el proveedor en red, los resultados comerciales quedan pendientes de otras tareas. El cierre de las sesiones sintéticas de [GEN-122](https://linear.app/genesisnavarra/issue/GEN-122) tiene un contrato separado.

## Stream de varios turnos

[GEN-128](https://linear.app/genesisnavarra/issue/GEN-128) añade `createOfflineVoiceStream` para el [WebSocket v2](offline-voice-websocket.md#gen-128--varios-turnos-por-websocket-v2). Recibe una sesión del mismo puerto, limita la entrada y salida por turno, y espera a un consumidor de salida. La sesión se abre al iniciar la llamada y se cierra al cancelarla, colgar o fallar. Un turno completo deja la sesión lista para el siguiente. El contrato de `runOfflineVoiceCall` y la ruta v1 siguen disponibles para sus consumidores actuales.
