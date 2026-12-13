# Independencia del dominio de conversación

[GEN-109](https://linear.app/genesisnavarra/issue/GEN-109) hace comprobable la dirección de dependencias descrita en el [ADR 0001](../adr/0001-limite-del-primer-runtime-http.md). La regla de ESLint `conversation/domain-imports` aplica al código productivo JavaScript y TypeScript de `packages/conversation/src/`.

El destino debe ser relativo (`./` o `../`) y, al normalizar la ruta, debe quedar dentro del código productivo de ese directorio. La regla rechaza paquetes externos, nombres de workspace, alias, rutas absolutas y módulos de Node con o sin el prefijo `node:`. Los directorios `adapter`, `adapters`, `application`, `infra`, `infrastructure` y `presentation` quedan fuera del dominio, al igual que `__tests__`, `test`, `tests`, `fixtures` y los archivos `*.test.*` y `*.spec.*`. Los scripts, las pruebas y el smoke que están fuera de `src/` siguen sujetos al lint general.

| Forma comprobada                    | Ejemplo                                                 |
| ----------------------------------- | ------------------------------------------------------- |
| Import estático o de efecto lateral | `import './value.js'`                                   |
| Reexport desde otro módulo          | `export * from './value.js'`                            |
| Import dinámico                     | `import('./value.js')`                                  |
| Import o referencia de tipo         | `type Value = import('./value.js').Value`               |
| Import TypeScript igual a require   | `import value = require('./value.js')`                  |
| Llamadas directas CommonJS          | `require('./value.js')`, `module.require('./value.js')` |

En llamadas dinámicas y CommonJS el destino debe ser una cadena literal o una plantilla sin interpolación. ESLint muestra el destino rechazado o señala la expresión que no puede comprobar.

La regla comprueba sintaxis y rutas léxicas. La resolución de módulos, enlaces simbólicos, funciones cargadoras indirectas, la E/S a través de globales y los efectos secundarios quedan fuera de esta comprobación. La revisión sigue siendo necesaria para confirmar la pureza de las funciones y la dirección de las dependencias.

## Reproducir

```sh
pnpm lint
pnpm verify
```

`pnpm lint` aplica la regla al código real y ejecuta `scripts/check-conversation-domain.test.mjs` con la configuración ESLint del repositorio. La prueba analiza fragmentos en memoria, sin ejecutarlos. Para ejecutarla por separado tras instalar las dependencias, usa `node --test scripts/check-conversation-domain.test.mjs`. Si se retira la regla, las aserciones que esperan diagnósticos fallan. GitHub Actions ejecuta el mismo gate a través de `pnpm verify`.
