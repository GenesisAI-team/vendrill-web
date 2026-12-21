# Biblioteca de objeciones comerciales

La biblioteca reúne 180 objeciones ficticias en español de España, nueve por cada una de las 20 familias. [GEN-117](https://linear.app/genesisnavarra/issue/GEN-117) aportó las primeras 40, [GEN-120](https://linear.app/genesisnavarra/issue/GEN-120) añadió otras 40 y [GEN-123](https://linear.app/genesisnavarra/issue/GEN-123) incorporó 40 sobre web, SEO, automatización e IA en pymes de los sectores aprobados. [GEN-167](https://linear.app/genesisnavarra/issue/GEN-167) añade 60, tres por familia, como parte del objetivo de 1.000 objeciones de [GEN-96](https://linear.app/genesisnavarra/issue/GEN-96).

## Formato

[objections.es-ES.json](objections.es-ES.json) es un archivo JSON en UTF-8. El campo `version` identifica la edición completa del conjunto. La edición `2` añadió de `obj-0041` a `obj-0080` y la edición `3` añadió de `obj-0081` a `obj-0120`. La edición `4` añade de `obj-0121` a `obj-0180` al final y conserva byte por byte los 120 registros previos. El array `objections` contiene estos campos por entrada.

| Campo    | Contenido                                                                             |
| -------- | ------------------------------------------------------------------------------------- |
| `id`     | Identificador estable con formato `obj-0001`. Conservarlo para la misma objeción.     |
| `family` | Identificador de una de las familias aprobadas, en minúsculas y separado por guiones. |
| `text`   | Intervención en español de España de la persona que atiende la llamada.               |

## Alcance editorial

Las frases se redactaron a partir de situaciones inventadas, sin marcas, empresas o casos reales, citas copiadas ni datos personales. El archivo contiene solo intervenciones del cliente, sin promesas ni respuestas del comercial. Las nueve negativas definitivas cierran explícitamente el contacto comercial.

En la edición 3, cada objeción añade una condición concreta de un sector y un servicio:

- En presupuesto, traducir las páginas de reserva desborda la partida del hotel (`obj-0085`), mientras que cobrar por cada factura rebasa el límite mensual de la asesoría durante los cierres trimestrales (`obj-0086`).
- En experiencias negativas, una automatización adjudicó la misma plaza de una academia a dos familias (`obj-0093`) y un cambio de SEO local hizo que los clientes confundieran el nombre de una barbería (`obj-0094`).
- En necesidades sectoriales, la web de una óptica debe reservar tiempo para enseñar a usar lentillas (`obj-0117`) y el aviso automático de una ingeniería debe señalar qué revisión del plano se anula (`obj-0118`).

En la edición 4 se revisó cada una de las 60 incorporaciones frente a su familia y las entradas anteriores. Se comprobaron el motivo principal, su diferencia respecto a otros casos, el registro oral y el cierre explícito de cada negativa definitiva. Por ejemplo, el negocio de fontanería cuestiona un informe de SEO que le atribuye reseñas ajenas (`obj-0137`), el hotel pide completar una reserva web usando solo el teclado (`obj-0163`) y el taller condiciona el aviso de recogida a la calibración de la cámara del parabrisas (`obj-0176`).

La familia indica el motivo principal. En una llamada pueden solaparse motivos, como la satisfacción con el servicio actual y la existencia de un proveedor. Las nueve muestras por familia sirven para ensayar el simulador. El reparto es editorial y queda fuera del alcance del catálogo estimar la frecuencia real de cada objeción, su representatividad por sector o calibrar la dificultad.

## Verificación

Desde la raíz, ejecutar:

```sh
pnpm exec vitest run packages/conversation/test/objections-dataset.test.ts
```

La prueba, incluida en `pnpm verify`, comprueba la edición y el formato, las 180 entradas repartidas en nueve por cada familia aprobada, los IDs consecutivos y los textos no vacíos y únicos tras normalizar Unicode, espacios y mayúsculas. También compara la huella SHA-256 de los primeros 120 registros en el JSON con la de la edición 3 para detectar cambios incluso en los espacios, el orden o la puntuación.
