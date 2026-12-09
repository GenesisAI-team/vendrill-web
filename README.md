# VENDRILL WEB

Simulador de llamadas comerciales. Este primer módulo de H2 calcula la métrica de resultado F6 n.º 2 de una llamada simulada finalizada.

## Duración transcurrida

`elapsedDurationMs(startMs, endMs)`, en `packages/conversation`, recibe dos marcas de tiempo de la misma referencia, en milisegundos. Ambas deben ser números enteros seguros y no negativos. Devuelve exactamente `endMs - startMs` en milisegundos, incluido cero cuando coinciden. Rechaza con `RangeError` las entradas inválidas y el fin anterior al inicio. No convierte cadenas, redondea valores ni completa marcas ausentes.

La duración incluye los silencios. La duración útil, el tiempo de habla, la puntuación y el coste son métricas independientes. El cálculo puro carece de reloj, E/S y dependencias de runtime. Los contratos externos, la integración y las pruebas E2E no aplican a este corte. H2 incorporará Sentry en el primer runtime instrumentable.

## Verificación

Con Node 24.22.3 (también en `.node-version`), desde la raíz de un checkout limpio:

```sh
npm install --global pnpm@10.28.2
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm mutate
git diff --check origin/main...HEAD
```

Vitest comprueba datos sintéticos. El TSR es la proporción de pruebas aprobadas sobre las ejecutadas (aprobadas y fallidas) y debe llegar al 100 %. Se exige al menos una prueba ejecutada y cero pruebas sin ejecutar, incluidas las omitidas y pendientes. La cobertura mínima por archivo de producción en `packages/conversation/src` es del 100 % en líneas, sentencias, funciones y ramas. Stryker muta ese mismo directorio con un umbral del 90 %. Los resultados quedan en los logs de GitHub Actions y, al ejecutar los comandos, en `coverage/` y `reports/mutation/`.
