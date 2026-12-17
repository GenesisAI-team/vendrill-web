# Detección offline del sector

[GEN-116](https://linear.app/genesisnavarra/issue/GEN-116) añade un resolver puro para saludos sintéticos escritos en castellano. Tras `pnpm build`, el subpath `@vendrill/conversation/business-sector` expone `resolveBusinessSector(saludo)`, la lista inmutable `BUSINESS_SECTORS` con los 40 identificadores aprobados y los tipos `BusinessSector` y `BusinessSectorResolution`.

```js
import { resolveBusinessSector } from '@vendrill/conversation/business-sector';

resolveBusinessSector('Buenos días, clínica veterinaria.'); // veterinarias
resolveBusinessSector('Hola, bar y cafetería.'); // generico
resolveBusinessSector('Hola, ¿en qué puedo ayudarle?'); // generico
```

- El resolver compara palabras completas y frases explícitas del catálogo. Admite mayúsculas, tildes compuestas o descompuestas y separadores como espacios o guiones. Distingue la ñ de la n. Los dígitos y el guion bajo adyacentes forman parte de la palabra.
- Una frase como «clínica veterinaria» prevalece sobre la palabra «clínica» dentro de esa misma mención. Si el saludo también contiene una mención independiente de «clínica», devuelve `generico`. Repetir menciones de un único sector conserva ese sector.
- Las frases terminan ante puntos, comas, dos puntos, punto y coma, signos de interrogación y exclamación o saltos de línea. Un saludo vacío, sin alias o con sectores diferentes sin resolver recibe `generico`.

El criterio es léxico y se limita a los alias enumerados en el dominio. Las paráfrasis desconocidas quedan fuera del contrato. Una palabra reconocida en una negación, cita o uso figurado puede producir una coincidencia léxica. El resolver trabaja con texto sintético, devuelve solo el identificador y descarta el texto al terminar. Su precisión con saludos reales queda por evaluar.
