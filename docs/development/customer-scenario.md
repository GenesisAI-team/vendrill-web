# Configuración del cliente simulado · GEN-136

Tras `pnpm build`, importa la función desde la raíz de `@vendrill/conversation`. Si tienes un saludo sintético, resuélvelo primero con el contrato de GEN-116.

```js
import { createCustomerScenario } from '@vendrill/conversation';
import { resolveBusinessSector } from '@vendrill/conversation/business-sector';

const sector = resolveBusinessSector('Hola, clínica veterinaria.');
const scenario = createCustomerScenario({ scenarioSeed: 0, sector });
// veterinarias, Ari Brumavela, titular con presupuesto disponible
// uninterested + guarded + rushed, interés 1, confianza 1, paciencia de 1 turno

const generic = createCustomerScenario({ scenarioSeed: 1 });
// generico, reserved + guarded + rushed, interés 2
```

`createCustomerScenario({ scenarioSeed, sector })` devuelve una configuración inmutable `v1`. Usa uno de los 40 identificadores canónicos de GEN-116 y una prioridad operativa sintética para cada uno. Un sector ausente, desconocido o ambiguo se representa con `generico`. El contrato recibe el identificador resuelto y carece de acceso al saludo. El nombre ficticio depende de la semilla, así que se conserva cuando llega la señal de sector. Una vez escogido el escenario, el consumidor puede mantener la misma instantánea durante la sesión.

## Modelo

| Atributo                            | Regla                                                                                                                                                                                                                  |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interés inicial (1–5)               | Una personalidad entre `uninterested`, `reserved`, `considering`, `curious` y `proactive`.                                                                                                                             |
| Confianza inicial (1–5)             | Una personalidad entre `guarded`, `skeptical`, `analytical`, `pragmatic` y `receptive`.                                                                                                                                |
| Ritmo                               | Una personalidad entre `rushed`, `direct`, `focused`, `deliberate` y `patient`. Cada una fija la disponibilidad en minutos y la paciencia de conversación en turnos.                                                   |
| Cargo, autoridad y presupuesto      | La persona titular decide y puede disponer de presupuesto o tenerlo congelado. La persona responsable de operaciones recomienda y necesita aprobación. Recepción deriva la consulta y carece de acceso al presupuesto. |
| Digitalización y experiencia previa | La tabla usa parejas explícitas de madurez y experiencia con compras o proyectos digitales. Incluye primera experiencia, experiencia positiva y experiencia negativa.                                                  |

Cada sector admite las 125 combinaciones de interés, confianza y ritmo. Los valores de comportamiento distinguen las 125 aun al descartar identidad, sector y etiquetas. Las cuatro situaciones comerciales y los cuatro contextos tecnológicos multiplican esas combinaciones hasta 2.000 configuraciones por sector. La función construye los campos vinculados a partir de perfiles completos para impedir contradicciones de cargo, autoridad, presupuesto y disponibilidad. Los minutos y los turnos describen dimensiones distintas y son horizontes de conversación sintéticos.

## Reproducción y calibración

La semilla es un entero entre 0 y 99 999 999, inclusive. `-0` equivale a `0`. Cualquier otro valor lanza `RangeError`. El modelo toma el residuo de la semilla por la longitud de cada tabla y pasa el cociente entero a la siguiente, en orden interés, confianza, ritmo, situación comercial y contexto tecnológico. El nombre se obtiene con la semilla original módulo la longitud de la lista de nombres. El orden de las tablas forma parte de `v1`. Conserva versión, semilla y sector resuelto para reconstruir una configuración.

Los valores son datos sintéticos para pruebas offline y los niveles son ordinales. Su relación con el comportamiento comercial y la frecuencia de cada perfil requiere calibración posterior. Esta función se consume como API independiente. La sesión offline existente conserva su propio contrato. Voz, objeciones y dificultad se incorporan por sus contratos en las tareas de integración.

[GEN-136](https://linear.app/genesisnavarra/issue/GEN-136) · [GEN-96, F2](https://linear.app/genesisnavarra/issue/GEN-96) · [GEN-116](business-sector-offline.md)
