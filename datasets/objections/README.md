# Biblioteca de objeciones comerciales

[GEN-117](https://linear.app/genesisnavarra/issue/GEN-117) aportó las primeras 40 objeciones ficticias en español de España para pruebas del simulador. [GEN-120](https://linear.app/genesisnavarra/issue/GEN-120) añadió otras 40, dos por familia. [GEN-123](https://linear.app/genesisnavarra/issue/GEN-123) incorpora 40 objeciones sobre web, SEO, automatización e IA en pymes de los sectores aprobados. La biblioteca reúne 120 entradas, seis por cada una de las 20 familias, dentro del objetivo de 1.000 objeciones de [GEN-96](https://linear.app/genesisnavarra/issue/GEN-96).

## Formato

[objections.es-ES.json](objections.es-ES.json) es un archivo JSON en UTF-8. El campo `version` identifica la edición completa del conjunto. La edición `2` añadió las entradas `obj-0041` a `obj-0080` a las 40 iniciales. La edición `3` conserva en orden los IDs, las familias y los textos de esas 80 entradas, y añade de `obj-0081` a `obj-0120`. El array `objections` contiene estos campos por entrada.

| Campo    | Contenido                                                                             |
| -------- | ------------------------------------------------------------------------------------- |
| `id`     | Identificador estable con formato `obj-0001`. Conservarlo para la misma objeción.     |
| `family` | Identificador de una de las familias aprobadas, en minúsculas y separado por guiones. |
| `text`   | Intervención en español de España de la persona que atiende la llamada.               |

## Alcance editorial

Las frases se redactaron a partir de situaciones inventadas, sin marcas, empresas o casos reales, citas copiadas ni datos personales. El archivo contiene solo intervenciones del cliente, sin promesas ni respuestas del comercial. Las seis negativas definitivas cierran explícitamente el contacto comercial.

En la edición 3, cada objeción añade una condición concreta de un sector y un servicio:

- En presupuesto, traducir las páginas de reserva desborda la partida del hotel (`obj-0085`), mientras que cobrar por cada factura rebasa el límite mensual de la asesoría durante los cierres trimestrales (`obj-0086`).
- En experiencias negativas, una automatización adjudicó la misma plaza de una academia a dos familias (`obj-0093`) y un cambio de SEO local hizo que los clientes confundieran el nombre de una barbería (`obj-0094`).
- En necesidades sectoriales, la web de una óptica debe reservar tiempo para enseñar a usar lentillas (`obj-0117`) y el aviso automático de una ingeniería debe señalar qué revisión del plano se anula (`obj-0118`).

La familia indica el motivo principal. En una llamada pueden solaparse motivos, como la satisfacción con el servicio actual y la existencia de un proveedor. Las seis muestras por familia sirven para ensayar el simulador. Estimar frecuencias, representatividad por sector y calibrar la dificultad quedan fuera del alcance del catálogo.

## Verificación

Desde la raíz, ejecutar:

```sh
pnpm exec vitest run packages/conversation/test/objections-dataset.test.ts
```

La prueba, incluida en `pnpm verify`, comprueba la versión y el formato del conjunto, las 120 entradas repartidas en seis por cada familia aprobada, los IDs consecutivos y que los textos sean no vacíos y únicos tras normalizar Unicode, espacios y mayúsculas. La revisión editorial coteja el lote nuevo con la edición 2 y comprueba la distinción de motivos, el registro oral y la claridad de las negativas definitivas.
