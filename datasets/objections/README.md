# Lote inicial de objeciones comerciales

[GEN-117](https://linear.app/genesisnavarra/issue/GEN-117) aporta 40 objeciones ficticias y originales en español de España para pruebas del simulador. Cada una de las 20 familias tiene dos muestras que expresan motivos o condiciones distintos. Es el primer lote del objetivo de 1.000 objeciones de [GEN-96](https://linear.app/genesisnavarra/issue/GEN-96).

## Formato

[objections.es-ES.json](objections.es-ES.json) es un archivo JSON en UTF-8. El campo `version` identifica la edición completa del conjunto. La edición inicial es `1`. El array `objections` contiene estos campos por entrada.

| Campo    | Contenido                                                                             |
| -------- | ------------------------------------------------------------------------------------- |
| `id`     | Identificador estable con formato `obj-0001`. Conservarlo para la misma objeción.     |
| `family` | Identificador de una de las familias aprobadas, en minúsculas y separado por guiones. |
| `text`   | Intervención en español de España de la persona que atiende la llamada.               |

## Alcance editorial

Las frases se redactaron para este lote a partir de situaciones inventadas. Los detalles de oficio son genéricos y los textos prescinden de marcas, empresas o casos reales, citas copiadas y datos personales. El archivo contiene solo intervenciones del cliente, sin promesas ni respuestas del comercial. Los casos de necesidades sectoriales se entienden por sí solos. Las dos negativas definitivas cierran explícitamente el contacto comercial.

La familia indica el motivo principal. En una llamada real pueden solaparse motivos, como la satisfacción con el servicio actual y la existencia de un proveedor. Este lote tampoco mide la frecuencia de las objeciones, la dificultad de responderlas ni la cobertura por sectores.

## Verificación

Desde la raíz, ejecutar:

```sh
pnpm exec vitest run packages/conversation/test/objections-dataset.test.ts
```

La prueba, incluida en `pnpm verify`, comprueba la versión, el conjunto exacto de familias, dos entradas por familia, el formato y la unicidad de los IDs, y textos no vacíos ni duplicados después de normalizar Unicode, espacios y mayúsculas. La distinción de motivos entre variantes, la naturalidad y la claridad del cierre requieren lectura editorial.
