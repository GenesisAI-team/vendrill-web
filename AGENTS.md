# Guía operativa de Vendrill Web

Antes de tocar el código, lee esta guía, el README, la issue asignada y sus dependencias, los ADR aplicables y las fuentes del proyecto. Confirma el repositorio `GenesisAI-team/vendrill-web`, la rama remota asignada, el estado del checkout y los criterios de aceptación. Limita el trabajo a esa issue y a este repositorio. [GEN-96](https://linear.app/genesisnavarra/issue/GEN-96) · [Protocolo Ultimate Coding](https://linear.app/genesisnavarra/document/protocolo-de-trabajo-ultimate-coding-chatgpt-codex-y-opencode-12e289b81826)

## Qué hay en el repositorio

- `packages/conversation` contiene el cálculo puro de duración transcurrida y sus pruebas. El [README](README.md) describe su contrato.
- `pnpm-workspace.yaml` y `pnpm-lock.yaml` definen el workspace y su único lockfile. `tsconfig.json`, Vitest y Stryker configuran TypeScript estricto y los controles del módulo. Los scripts de [package.json](package.json) y el [workflow de verificación](.github/workflows/verify.yml) indican qué se ejecuta en cada revisión.
- `pnpm build` genera el JavaScript ESM y las declaraciones de `packages/conversation`. El smoke verifica su export compilado desde Node. Sentry está previsto para el primer runtime instrumentable.

## Límites de arquitectura

Todo dominio debe encontrarse dentro de una frontera `domain/` explícita. Su código productivo solo puede importar dependencias productivas de su propio dominio, incluidos sus descendientes a cualquier profundidad. Las dependencias externas se rechazan por defecto.

Cuando la issue lo requiera, aplica Clean Architecture, Hexagonal y Onion en el monolito modular. Mantén las dependencias hacia el dominio. El dominio contiene reglas e invariantes y usa funciones puras para los cálculos, sin reloj del sistema, E/S, frameworks, SDK ni acceso a datos. Aplicación orquesta casos de uso y define puertos. Infraestructura y presentación implementan adaptadores de salida y entrada. Conserva TypeScript estricto y crea capas o puertos cuando el caso de uso los necesite. [GEN-96, §§5 y 11](https://linear.app/genesisnavarra/issue/GEN-96)

## Instalación y verificación

Usa pnpm como único gestor. Desde la raíz, valida Node `24.22.3` según `.node-version` y pnpm `10.28.2` según `packageManager`. Si cambian las versiones fijadas, sigue las del checkout. En local y en Codex Cloud, comprueba Corepack y qué ejecutable resuelve el PATH. Habilita el shim si hace falta y comprueba de nuevo la ruta y la versión antes de instalar. Si hay un conflicto de PATH o permisos, informa del fallo y evita elevar privilegios o instalar herramientas globales.

```sh
node --version
corepack --version
command -v pnpm
# Solo si hace falta habilitar el shim de Corepack.
corepack enable pnpm
command -v pnpm
pnpm --version
pnpm install --frozen-lockfile
pnpm verify
```

`pnpm verify` es la entrada principal. Ejecuta lint, formato, `pnpm check` (typecheck y Vitest con cobertura y control TSR), `pnpm build`, `pnpm smoke:conversation` y `pnpm mutate` (Stryker). En GitHub Actions, `actions/setup-node` lee `.node-version` y `pnpm/action-setup` lee `packageManager`. El workflow de PR ejecuta la instalación congelada y `pnpm verify`.

- Para cambios de comportamiento, aplica TDD y registra el fallo inicial por la razón esperada, el paso a verde y el resultado tras refactorizar. Ejecuta las pruebas aplicables al alcance.
- Exige TSR del 100 % con al menos una prueba ejecutada y cero omitidas o pendientes. Informa por separado de las pruebas bloqueadas o sin ejecutar.
- Aplica cobertura por archivo según su clasificación. CORE exige 100 %, IMPORTANT 80 % e INFRASTRUCTURE declarativa carece de mínimo. Conserva los umbrales configurados. La base exige 100 % en líneas, sentencias, funciones y ramas para cada archivo de producción de `packages/conversation/src`.
- Ejecuta mutación cuando aplique al código de dominio y revisa los mutantes supervivientes. La base de Stryker exige al menos 90 % en `packages/conversation/src`. Usa los informes de `coverage/` y `reports/mutation/` para respaldar resultados.

## Issue y pull request

1. Usa una rama y una PR por issue. Reutiliza la rama remota asignada. La convención es `<tipo>/GEN-N-descripcion`, con tipo `feat`, `fix`, `refactor`, `chore`, `docs` o `perf`. Incluye `GEN-N` en commits y PR. Trabaja en la rama de la issue y abre la PR hacia `main`.
2. Si la issue tiene la etiqueta `human`, recoge y analiza el contexto, contacta al responsable y pausa **antes de implementar**. Reanuda solo con respuesta expresa. Escala también los bloqueos reales de permisos, seguridad, credenciales, costes o despliegue. Deja las etiquetas en manos del propietario o de planificación autorizada.
3. Mantén los secretos fuera del repo, Linear, chat, PR y logs. Usa el canal seguro aprobado para credenciales. Cualquier gasto, cambio de permisos o despliegue requiere autorización expresa. Respeta los controles de GitHub.
4. Antes de abrir la PR, ejecuta `git fetch origin main` y usa `git diff --name-status FETCH_HEAD...HEAD` para comprobar el alcance y `git diff --check FETCH_HEAD...HEAD` para revisar el diff de los commits. Enlaza la issue y documenta aceptación, comprobaciones y resultados, riesgos y límites. Distingue lo ejecutado, lo pendiente y lo que no aplica. Aporta como evidencia independiente los checks de GitHub Actions correspondientes al SHA final.
5. La revisión y la fusión corresponden al equipo humano. Deja la PR para revisión y evita activar auto-merge. La aceptación exige criterios satisfechos y fusión verificada. [GEN-96, §§18–21](https://linear.app/genesisnavarra/issue/GEN-96) · [Protocolo Ultimate Coding](https://linear.app/genesisnavarra/document/protocolo-de-trabajo-ultimate-coding-chatgpt-codex-y-opencode-12e289b81826)
