# Biblioteca de objeciones comerciales

La biblioteca reúne 300 objeciones ficticias en español de España, quince por cada una de las 20 familias. [GEN-117](https://linear.app/genesisnavarra/issue/GEN-117) aportó las primeras 40, [GEN-120](https://linear.app/genesisnavarra/issue/GEN-120) añadió otras 40 y [GEN-123](https://linear.app/genesisnavarra/issue/GEN-123) incorporó 40 sobre web, SEO, automatización e IA. [GEN-167](https://linear.app/genesisnavarra/issue/GEN-167), [GEN-168](https://linear.app/genesisnavarra/issue/GEN-168) y [GEN-171](https://linear.app/genesisnavarra/issue/GEN-171) aportaron 60 cada una, tres por familia en cada lote. El objetivo sigue siendo completar 1.000 objeciones. [GEN-137](https://linear.app/genesisnavarra/issue/GEN-137)

## Formato

[objections.es-ES.json](objections.es-ES.json) es un archivo JSON en UTF-8. El campo `version` identifica la edición completa del conjunto. La edición `2` añadió de `obj-0041` a `obj-0080`, la edición `3` de `obj-0081` a `obj-0120` y la edición `4` de `obj-0121` a `obj-0180`. La edición `5` añadió de `obj-0181` a `obj-0240` y conserva byte por byte los 180 registros previos. La edición `6` añade de `obj-0241` a `obj-0300` al final y conserva byte por byte los 240 registros previos. El array `objections` contiene estos campos por entrada.

| Campo    | Contenido                                                                             |
| -------- | ------------------------------------------------------------------------------------- |
| `id`     | Identificador estable con formato `obj-0001`. Conservarlo para la misma objeción.     |
| `family` | Identificador de una de las familias aprobadas, en minúsculas y separado por guiones. |
| `text`   | Intervención en español de España de la persona que atiende la llamada.               |

## Alcance editorial

Las frases se redactaron a partir de situaciones inventadas, sin marcas, empresas o casos reales, citas copiadas ni datos personales. El archivo contiene solo intervenciones del cliente, sin promesas ni respuestas del comercial. Las quince negativas definitivas cierran explícitamente el contacto comercial.

En la edición 3, cada objeción añade una condición concreta de un sector y un servicio:

- En presupuesto, traducir las páginas de reserva desborda la partida del hotel (`obj-0085`), mientras que cobrar por cada factura rebasa el límite mensual de la asesoría durante los cierres trimestrales (`obj-0086`).
- En experiencias negativas, una automatización adjudicó la misma plaza de una academia a dos familias (`obj-0093`) y un cambio de SEO local hizo que los clientes confundieran el nombre de una barbería (`obj-0094`).
- En necesidades sectoriales, la web de una óptica debe reservar tiempo para enseñar a usar lentillas (`obj-0117`) y el aviso automático de una ingeniería debe señalar qué revisión del plano se anula (`obj-0118`).

En la edición 4 se revisó cada una de las 60 incorporaciones frente a su familia y las entradas anteriores. Se comprobaron el motivo principal, su diferencia respecto a otros casos, el registro oral y el cierre explícito de cada negativa definitiva. Por ejemplo, el negocio de fontanería cuestiona un informe de SEO que le atribuye reseñas ajenas (`obj-0137`), el hotel pide completar una reserva web usando solo el teclado (`obj-0163`) y el taller condiciona el aviso de recogida a la calibración de la cámara del parabrisas (`obj-0176`).

En la edición 5 se leyó cada frase como intervención telefónica y se comparó su motivo principal con los casos nuevos y anteriores de su familia. La revisión también cruzó familias cercanas, como presupuesto y rentabilidad, o aplazamiento y evasión. Por ejemplo, la óptica ya contabiliza las monturas mientras cuadra la caja, por lo que la IA no le ahorraría horas de turno (`obj-0221`), y el spa quiere probar un circuito completo antes de anunciar las horas de entrada en la web (`obj-0205`). Se revisó que los tres rechazos definitivos del lote cerraran la oferta y el contacto (`obj-0238` a `obj-0240`).

En la edición 6 se revisaron las 60 objeciones por familia y frente a casos previos, atendiendo al motivo principal, el contexto del sector y el servicio mencionado. También se compararon familias próximas: falta de tiempo con prioridades, presupuesto con rentabilidad, proveedor existente con competencia, y aplazamiento con evasión. Los casos concretan situaciones distintas, como el formato de exportación de las órdenes de una encuadernación (`obj-0275`), la recuperación de datos al finalizar el servicio de una cooperativa (`obj-0287`) y los horarios separados por animal en una residencia canina (`obj-0295`). Los tres rechazos definitivos cierran expresamente tanto la oferta como el contacto (`obj-0298` a `obj-0300`).

La familia indica el motivo principal. En una llamada pueden solaparse motivos, como la satisfacción con el servicio actual y la existencia de un proveedor. Las quince muestras por familia sirven para ensayar el simulador. El reparto responde a un criterio editorial, no a una medición de prevalencia. Quedan fuera del alcance la frecuencia real de cada objeción, su representatividad por sector y la calibración de la dificultad.

## Verificación

Desde la raíz, ejecutar:

```sh
pnpm exec vitest run packages/conversation/test/objections-dataset.test.ts
```

La prueba, incluida en `pnpm verify`, comprueba la edición y el esquema, las 300 entradas repartidas en quince por cada familia aprobada, los IDs consecutivos y los textos no vacíos y únicos tras normalizar Unicode, espacios y mayúsculas. También compara la huella SHA-256 de los primeros 240 registros en el JSON con la de la edición 5 para detectar cambios incluso en los espacios, el orden o la puntuación.
