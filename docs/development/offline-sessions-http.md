# GEN-122 · Sesiones offline por HTTP

La API local acepta únicamente saludos y turnos sintéticos. Los datos pertenecen a la instancia del servidor y se pierden al cerrarla. Mantén el proceso ligado a loopback y usa datos ficticios.

| Método y ruta              | Solicitud                                                          | Respuesta de éxito                                                                |
| -------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `POST /sessions`           | JSON con `greeting`, cadena con algún carácter distinto de espacio | `201` con `{ "id": "…", "status": "open" }` y la cabecera `Location: /sessions/…` |
| `GET /sessions/:id`        | ID devuelto por el alta                                            | `200` con la sesión abierta o el resultado cerrado                                |
| `POST /sessions/:id/close` | JSON con `steps` y `closeReason`                                   | `200` con el resultado cerrado, idéntico al de GET                                |

Cada elemento de `steps` tiene un `turn` y una `action` opcional. El turno exige `id`, `speaker` (`salesperson` o `customer`), `startMs`, `endMs` y `status` (`completed`, `interrupted` o `failed`). Admite `text` como cadena opcional. Las marcas son enteros seguros no negativos en milisegundos y el final debe ser igual o posterior al inicio. La acción tiene un único campo `type` con uno de los valores `present-value`, `continue-pitch`, `request-appointment`, `record-appointment` o `hang-up`. Los motivos que admite la solicitud son `transport-local`, `transport-remote`, `transport-error` e `interrupted`. La lista de turnos puede estar vacía.

La respuesta cerrada contiene `id`, `status: "closed"`, `sector`, `closeReason`, `outcome` y `turns`. El simulador produce el resultado comercial y puede sustituir el motivo por `customer-refusal` o `customer-patience`. El historial conserva el orden temporal de los turnos y mantiene el orden de entrada en los empates. Las acciones se aplican en el orden del cuerpo. El [contrato del simulador](offline-simulation.md) describe las transiciones y la deduplicación de turnos.

El alta genera un ID y guarda el saludo en el estado abierto. Al cerrar, la aplicación llama a `createOfflineSimulation.run()` para guardar la instantánea cerrada en el repositorio en memoria de la instancia. La aplicación conserva el resultado y la solicitud de cierre aceptada. Un reintento con los mismos valores devuelve el mismo resultado, aunque se reordenen las propiedades JSON. El orden de los pasos sí cuenta.

| Código | Cuerpo                               | Condición                                                                                                                                                       |
| ------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | `{"error":"Invalid Request"}`        | JSON mal formado, esquema inválido o cierre de una sesión abierta rechazado por las invariantes del simulador. La sesión abierta admite un reintento corregido. |
| `404`  | `{"error":"Not Found"}`              | ID desconocido en una solicitud válida.                                                                                                                         |
| `409`  | `{"error":"Session Already Closed"}` | Solicitud de cierre distinta de la aceptada que cumple el esquema. El resultado original se conserva.                                                           |
| `500`  | `{"error":"Internal Server Error"}`  | Fallo interno. El manejador existente emite únicamente el evento genérico al reportador, si está habilitado.                                                    |

## Ejemplo local

Compila con `pnpm build` y ejecuta `node --no-strip-types apps/api/dist/main.js` sin habilitar telemetría. En otra terminal, usa el puerto local que anuncia el proceso.

```sh
api=http://127.0.0.1:3000
id="$(curl -fsS "$api/sessions" -H 'Content-Type: application/json' \
  --data '{"greeting":"Buenos días, clínica veterinaria."}' |
  node -pe 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).id')"
curl -fsS "$api/sessions/$id"

curl -fsS "$api/sessions/$id/close" -H 'Content-Type: application/json' --data-binary @- <<'JSON'
{
  "closeReason": "transport-local",
  "steps": [
    {
      "turn": {"id":"valor","speaker":"salesperson","startMs":0,"endMs":500,"status":"completed"},
      "action": {"type":"present-value"}
    },
    {
      "turn": {"id":"acuerdo","speaker":"salesperson","startMs":500,"endMs":900,"status":"completed"},
      "action": {"type":"request-appointment"}
    },
    {
      "turn": {"id":"cita","speaker":"salesperson","startMs":900,"endMs":1200,"status":"completed"},
      "action": {"type":"record-appointment"}
    }
  ]
}
JSON

curl -fsS "$api/sessions/$id"
```

El último GET devuelve el mismo resultado que el cierre, con `sector: "veterinarias"` y `outcome: "appointment-recorded"`. La memoria crece a medida que se crean sesiones y conserva tanto los resultados como las solicitudes de cierre para comprobar reintentos. El alcance es una instancia local y efímera.

Las pruebas con Fastify `inject()` cubren el ciclo completo, la cita, la negativa, los errores sanitizados, la recuperación tras una validación o un fallo de escritura, la concurrencia de cierres idénticos y el aislamiento. La suite existente conserva los contratos de health, observabilidad offline y cierre del proceso. Ejecuta todos los controles con `pnpm verify`.
