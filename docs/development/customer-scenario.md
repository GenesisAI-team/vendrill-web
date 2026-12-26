# Configuración del cliente simulado · GEN-136 y GEN-138

Tras `pnpm build`, importa la función desde la raíz de `@vendrill/conversation`. Si tienes un saludo sintético, resuélvelo primero con el contrato de GEN-116.

```js
import { createCustomerScenario } from '@vendrill/conversation';
import { resolveBusinessSector } from '@vendrill/conversation/business-sector';

const sector = resolveBusinessSector('Hola, clínica veterinaria.');
const scenario = createCustomerScenario({ scenarioSeed: 0, sector });
// veterinarias, Ari Brumavela, titular con presupuesto disponible
// dificultad dificil, configuración v2
// uninterested + guarded + rushed, interés 1, confianza 1, paciencia de 1 turno

const generic = createCustomerScenario({ scenarioSeed: 1 });
// generico, reserved + guarded + rushed, interés 2
```

`createCustomerScenario({ scenarioSeed, sector, version })` devuelve una configuración inmutable. Usa uno de los 40 identificadores canónicos de GEN-116 y una prioridad operativa sintética para cada uno. Un sector ausente, desconocido o ambiguo se representa con `generico`. El contrato recibe el identificador resuelto y el saludo queda en el llamador. Resolver el sector cambia solamente el sector y la prioridad operativa. El consumidor puede conservar la última instantánea durante la sesión.

La configuración `v2` es la predeterminada. Pasa `version: 'v1'` para reconstruir los perfiles de GEN-136 a partir de la semilla anterior. Ambas versiones añaden `difficulty` como campo de salida y conservan el nombre, el contexto comercial y el contexto tecnológico para la misma semilla.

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

La semilla es un entero entre 0 y 99 999 999, inclusive. `-0` equivale a `0`. Una semilla inválida o una versión desconocida lanza `RangeError`, para que el llamador pueda corregir la entrada sin sustituir la identidad ni reinterpretar la versión. Conserva versión, semilla y sector resuelto para reconstruir una configuración.

El selector de GEN-121 recibe la semilla original. Su distribución sobre semillas uniformes es 5 % fácil, 15 % normal, 35 % difícil, 30 % experto y 15 % extremo. La dificultad se fija antes de seleccionar los perfiles y es independiente del sector y de la versión de configuración.

| Dificultad | Interés favorecido | Confianza favorecida | Ritmo favorecido |
| ---------- | ------------------ | -------------------- | ---------------- |
| `facil`    | `proactive`        | `receptive`          | `patient`        |
| `normal`   | `curious`          | `pragmatic`          | `deliberate`     |
| `dificil`  | `considering`      | `analytical`         | `focused`        |
| `experto`  | `reserved`         | `skeptical`          | `direct`         |
| `extremo`  | `uninterested`     | `guarded`            | `rushed`         |

En `v2`, cada eje conserva sus cinco perfiles y añade una sexta posición para el perfil favorecido. La ponderación por posición es 2 para ese perfil y 1 para cada uno de los restantes. El modelo toma el residuo por 6 y pasa el cociente entero al siguiente eje, en orden interés, confianza y ritmo. En `v1` usa el mismo procedimiento en base 5. Para ambas versiones, los contextos comercial y tecnológico parten del cociente de la semilla original entre 125 y el nombre se obtiene con la semilla original módulo la longitud de la lista de nombres. Los pesos relativos de perfil y los porcentajes de dificultad describen selecciones distintas.

Los valores son sintéticos y ordinales. Las pruebas cuentan los cinco niveles para las semillas consecutivas de 0 a 9 999 y comprueban los extremos de los intervalos del selector. La calibración de dificultad y realismo comercial con tráfico autorizado corresponde al bloque 35/36 del roadmap, [GEN-161](https://linear.app/genesisnavarra/issue/GEN-161). La API genera el escenario offline. Su integración con una sesión de voz corresponde a [GEN-139](https://linear.app/genesisnavarra/issue/GEN-139).

[GEN-138](https://linear.app/genesisnavarra/issue/GEN-138) · [GEN-136](https://linear.app/genesisnavarra/issue/GEN-136) · [GEN-121](https://linear.app/genesisnavarra/issue/GEN-121) · [GEN-96, F2 y F4](https://linear.app/genesisnavarra/issue/GEN-96) · [GEN-116](business-sector-offline.md)
