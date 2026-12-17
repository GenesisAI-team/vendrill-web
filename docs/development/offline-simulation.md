# Flujo de simulación offline · GEN-119

Tras `pnpm build`, ejecuta este ejemplo desde `packages/conversation`. El caso de uso recibe un saludo sintético, un ID estable y una secuencia de turnos con acciones opcionales.

```js
import { createOfflineSimulation, InMemoryCallHistoryRepository } from '@vendrill/conversation';

const simulation = createOfflineSimulation(new InMemoryCallHistoryRepository());
const id = 'simulacion-1';
const actions = ['present-value', 'request-appointment', 'record-appointment'];
const result = simulation.run({
  id,
  greeting: 'Buenos días, clínica veterinaria.',
  closeReason: 'transport-local',
  steps: actions.map((type, index) => ({
    turn: {
      id: `turno-${index + 1}`,
      speaker: 'salesperson',
      startMs: index * 1_000,
      endMs: index * 1_000 + 500,
      status: 'completed',
    },
    action: { type },
  })),
});

console.log(result.sector); // veterinarias
console.log(simulation.get(id)?.outcome); // appointment-recorded
```

- La señal de sector procede del resolver léxico. Forma parte del resultado de la simulación y el cliente ficticio usa las mismas reglas para todos los sectores, incluido `generico`.
- El simulador aplica acciones en el orden de entrada y solo en turnos completados. El historial conserva también los turnos sin acción, fallidos e interrumpidos, con los tiempos aportados por el llamador. Ordena por inicio y mantiene el orden de entrada en los empates.
- El acuerdo y el registro de cita son acciones distintas. Una nueva acción inválida para el estado actual deja el resultado comercial intacto. Un cuelgue del cliente registra el motivo del dominio. En los demás casos se aplica el motivo de cierre aportado.
- Repetir un ID de sesión existente devuelve `duplicate` y el historial original sigue consultable. Dentro de una sesión, un turno con el mismo ID, campos y acción se omite al repetirlo. Si cambian los campos o la acción, el flujo lanza `RangeError`. Los identificadores vacíos y los tiempos inválidos también lanzan `RangeError`.
- El caso de uso síncrono prepara el historial con el puerto `CallHistoryRepository` y guarda la instantánea cerrada una sola vez. Un fallo de validación deja el ID libre para un reintento. Si el repositorio lanza una excepción, se propaga. El adaptador en memoria permite consultar el resultado mientras viva la instancia del repositorio.

[GEN-119](https://linear.app/genesisnavarra/issue/GEN-119)
