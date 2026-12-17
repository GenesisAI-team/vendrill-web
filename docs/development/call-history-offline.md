# Historial de llamadas offline · GEN-115

El punto de entrada de `@vendrill/conversation` exporta `createCallHistory` y el puerto `CallHistoryRepository`. Para un proceso de prueba, inyecta `InMemoryCallHistoryRepository`. Varias instancias del caso de uso comparten sesiones si reciben el mismo repositorio. Los datos se pierden al terminar el proceso o descartar el repositorio.

Tras `pnpm build`, el ejemplo usa el export ESM público del paquete. Puede ejecutarse con Node desde `packages/conversation`.

```js
import { strictEqual } from 'node:assert/strict';
import {
  createCallHistory,
  InMemoryCallHistoryRepository,
  startSimulatedCustomerSession,
} from '@vendrill/conversation';

const history = createCallHistory(new InMemoryCallHistoryRepository());
const id = 'llamada-ficticia-1';
strictEqual(history.start(id), 'recorded');

const turn = {
  id: 'turno-1',
  speaker: 'salesperson',
  startMs: 0,
  endMs: 1200,
  status: 'completed',
  text: 'Texto sintético de prueba.',
};
strictEqual(history.registerTurn(id, turn), 'recorded');
strictEqual(history.registerTurn(id, { ...turn }), 'duplicate');

const presented = startSimulatedCustomerSession().apply({ type: 'present-value' });
const agreed = presented.session.apply({ type: 'request-appointment' });
strictEqual(agreed.event, 'appointment-agreed');
history.recordCommercialEvent(id, agreed.event);
strictEqual(history.get(id).outcome, 'appointment-agreed');

const booked = agreed.session.apply({ type: 'record-appointment' });
strictEqual(booked.event, 'appointment-recorded');
history.recordCommercialEvent(id, booked.event);
history.close(id, 'transport-local');

const detail = history.get(id);
strictEqual(detail.status, 'closed');
strictEqual(detail.outcome, 'appointment-recorded');
strictEqual(detail.closeReason, 'transport-local');
strictEqual(detail.turns.length, 1);
```

- `start` exige un ID de sesión con contenido. `get` devuelve una instantánea inmutable o `undefined`. Ordena los turnos por inicio y mantiene el orden de registro en caso de empate. Los tiempos relativos son enteros seguros en milisegundos, de cero en adelante, con fin igual o posterior al inicio. Un identificador de turno vacío o solo con espacios, o tiempos inválidos, provocan un `RangeError`.
- Cada ID de turno es único dentro de su sesión. Con los mismos campos, el reenvío devuelve `duplicate`. Un campo distinto devuelve `conflict`. Un turno `interrupted` o `failed` conserva su estado. Para reintentar la acción en una sesión abierta, registra otro turno con un ID nuevo. El texto opcional procede exclusivamente de datos sintéticos aportados por el llamador.
- `recordCommercialEvent` recibe el evento comercial tipado del simulador. `appointment-agreed` refleja un acuerdo pendiente. `appointment-recorded` solo se aplica después del acuerdo, una vez por sesión. `appointment-refused` conserva la negativa. El llamador traslada los eventos en el orden del simulador.
- `close` registra el primer motivo de cierre. Repetir el mismo devuelve `duplicate` y otro motivo devuelve `conflict`. Un cierre de transporte o una interrupción preserva el resultado comercial y jamás confirma una cita pendiente. La sesión cerrada sigue consultable y rechaza nuevos turnos o cambios de resultado con `closed`. Las escrituras sobre una sesión inexistente devuelven `missing-session`.
- La integración es explícita y síncrona, dentro del mismo proceso. El repositorio guarda instantáneas inmutables completas y la aplicación coordina las escrituras. Este corte carece de conexión automática con el simulador o la voz, audio, persistencia duradera, HTTP y control de acceso.

[GEN-115](https://linear.app/genesisnavarra/issue/GEN-115)
