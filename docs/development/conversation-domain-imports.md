# Independencia del dominio de conversación

[GEN-109](https://linear.app/genesisnavarra/issue/GEN-109) aplica la dirección de dependencias descrita en el [ADR 0001](../adr/0001-limite-del-primer-runtime-http.md). La raíz del dominio es `packages/conversation/src/domain/`. La regla de ESLint `conversation/domain-imports` cubre sus archivos productivos JavaScript y TypeScript a cualquier profundidad. `elapsed-duration.ts` vive allí y sigue disponible mediante la exportación pública `@vendrill/conversation`.

## Frontera

El destino debe ser relativo y, después de normalizar sus segmentos, debe quedar dentro de la raíz del dominio. Se permiten dependencias en la misma carpeta, en descendientes, entre hermanas y hacia un ascendiente interno, incluso con varios `../`. Cualquier destino fuera de la raíz se rechaza por defecto, incluidos los hermanos `utils/`, `application/` y `domain-other/`, otros paquetes, alias, rutas absolutas, librerías y módulos de Node. Una carpeta productiva dentro de la raíz se admite independientemente de su nombre.

Los archivos `*.test.*` y `*.spec.*` de JS/TS y los directorios `__tests__/`, `__fixtures__/`, `test/`, `tests/`, `fixtures/`, `node_modules/` y de salida generada quedan fuera del código productivo. El gate excluye esos orígenes y rechaza dependencias hacia ellos. Los scripts, el smoke y las pruebas fuera de `src/domain/` siguen sujetos al lint general.

| Forma comprobada                    | Ejemplo                                                 |
| ----------------------------------- | ------------------------------------------------------- |
| Import estático o de efecto lateral | `import './value.js'`                                   |
| Reexport desde otro módulo          | `export * from './value.js'`                            |
| Import dinámico                     | `import('./value.js')`                                  |
| Import o referencia de tipo         | `type Value = import('./value.js').Value`               |
| Import TypeScript igual a require   | `import value = require('./value.js')`                  |
| Llamadas directas CommonJS          | `require('./value.js')`, `module.require('./value.js')` |

Las llamadas comprobadas requieren una cadena literal o una plantilla sin interpolación. El diagnóstico señala el destino rechazado o indica que no se pudo verificar.

## Resolución y límites

La regla comprueba la ruta relativa y los archivos obtenidos por resolución directa ESM, resolución CommonJS para las llamadas correspondientes y resolución TypeScript NodeNext. Así comprueba sustituciones como `.js` a `.ts`, declaraciones de tipos e índices CommonJS. Verifica la ruta física de cada resultado, incluidos los enlaces simbólicos. Si no encuentra un módulo válido, el lint falla. Una declaración por sí sola basta para una dependencia exclusivamente de tipos.

La comprobación usa el árbol de archivos disponible durante el lint. No ejecuta módulos ni simula cargadores personalizados, funciones cargadoras indirectas, otros procesos de build o las condiciones de ejecución de un despliegue. La revisión sigue siendo necesaria para detectar accesos a globales y efectos secundarios.

## Reproducir

```sh
pnpm lint
pnpm verify
```

`pnpm lint` aplica la regla al código real y ejecuta `scripts/check-conversation-domain.test.mjs` con la configuración ESLint del repositorio. Los casos de sintaxis se analizan en memoria. Los casos de resolución usan archivos y enlaces temporales sin ejecutar sus módulos. Una prueba comprueba el archivo productivo de duración y exige que el mismo archivo reciba un diagnóstico al analizar en memoria un import externo. GitHub Actions ejecuta el mismo gate mediante `pnpm verify`.
