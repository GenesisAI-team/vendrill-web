# Biblioteca de objeciones comerciales

[GEN-117](https://linear.app/genesisnavarra/issue/GEN-117) aportó las primeras 40 objeciones ficticias en español de España para pruebas del simulador. [GEN-120](https://linear.app/genesisnavarra/issue/GEN-120) añade otras 40 originales, dos por familia. La biblioteca reúne 80 entradas, cuatro por cada una de las 20 familias, dentro del objetivo de 1.000 objeciones de [GEN-96](https://linear.app/genesisnavarra/issue/GEN-96).

## Formato

[objections.es-ES.json](objections.es-ES.json) es un archivo JSON en UTF-8. El campo `version` identifica la edición completa del conjunto. La edición `2` conserva los IDs, las familias y los textos de la edición `1` (`obj-0001` a `obj-0040`) y añade las entradas `obj-0041` a `obj-0080`. El array `objections` contiene estos campos por entrada.

| Campo    | Contenido                                                                             |
| -------- | ------------------------------------------------------------------------------------- |
| `id`     | Identificador estable con formato `obj-0001`. Conservarlo para la misma objeción.     |
| `family` | Identificador de una de las familias aprobadas, en minúsculas y separado por guiones. |
| `text`   | Intervención en español de España de la persona que atiende la llamada.               |

## Alcance editorial

Las frases se redactaron a partir de situaciones inventadas. Los detalles de oficio son genéricos y los textos prescinden de marcas, empresas o casos reales, citas copiadas y datos personales. El archivo contiene solo intervenciones del cliente, sin promesas ni respuestas del comercial. Los casos de necesidades sectoriales se entienden por sí solos. Las cuatro negativas definitivas cierran explícitamente el contacto comercial.

- En presupuesto, agotar la partida del trimestre (`obj-0045`) y disponer de fondos asignados solo a formación (`obj-0046`) impiden contratar por motivos distintos.
- En riesgo contractual, preocupa una subida de cuota sin tope (`obj-0075`) o que el contrato deje sin aclarar quién responde por una caída del servicio (`obj-0076`). El primer lote cubría la permanencia y la recuperación del historial.
- En necesidades sectoriales, una reserva de plantas debe descontarse del stock disponible (`obj-0077`) y un resguardo de tintorería debe seguir abierto cuando se recogen solo algunas prendas (`obj-0078`).
- En rechazo definitivo, una persona cierra el contacto por un presupuesto cancelado (`obj-0079`) y otra pide el cese de todas las ofertas del proveedor por teléfono y correo (`obj-0080`).

La familia indica el motivo principal. En una llamada real pueden solaparse motivos, como la satisfacción con el servicio actual y la existencia de un proveedor. Las cuatro muestras por familia sirven para ensayar el simulador. La frecuencia de las objeciones, la dificultad para responderlas y la representatividad por sectores quedan fuera del alcance de estos lotes.

## Verificación

Desde la raíz, ejecutar:

```sh
pnpm exec vitest run packages/conversation/test/objections-dataset.test.ts
```

La prueba, incluida en `pnpm verify`, comprueba la versión y el formato del conjunto, las 80 entradas repartidas en cuatro por cada familia aprobada, el formato y la unicidad de los IDs y que los textos sean no vacíos y únicos tras normalizar Unicode, espacios y mayúsculas. La distinción de motivos entre variantes, el registro oral y la claridad del cierre se revisan leyendo los textos.
