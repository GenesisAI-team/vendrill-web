# Cliente ficticio offline

`startSimulatedCustomerSession()` inicia una sesión nueva con el prospecto ficticio Noa Miral y dos turnos de paciencia. Cada acción tipada devuelve una sesión inmutable y un evento de dominio. Usa la sesión devuelta para aplicar el turno siguiente.

```js
import { startSimulatedCustomerSession } from '@vendrill/conversation';

const start = startSimulatedCustomerSession();
const { session: receptive } = start.apply({ type: 'present-value' });
const { session: agreed, event: agreement } = receptive.apply({ type: 'request-appointment' });
// agreement === 'appointment-agreed'
const { event: outcome } = agreed.apply({ type: 'record-appointment' });
// outcome === 'appointment-recorded'
```

- `present-value` presenta valor una vez. `request-appointment` obtiene un acuerdo explícito del prospecto si ya se presentó valor, o una negativa definitiva si aún no se presentó.
- `record-appointment` requiere ese acuerdo. Registra una única cita y cierra la sesión.
- Cada `continue-pitch` consume un turno de paciencia. Al agotarla o recibir una negativa definitiva, el único paso válido es `hang-up`. El cuelgue conserva su motivo y cierra la sesión.
- Una acción inválida devuelve la misma sesión y `event: null`. El simulador opera con comandos tipados y carece de entrada de texto libre.
