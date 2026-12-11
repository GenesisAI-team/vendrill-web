# Hooks de Git de Vendrill Web

[GEN-106](https://linear.app/genesisnavarra/issue/GEN-106) configura los controles locales de H2 con Husky 9.1.7. GitHub Actions sigue ejecutando la verificación completa, incluida la mutación.

## Instalación

Desde la raíz del checkout, verifica Node `24.22.3`, Corepack y que el ejecutable de pnpm sea el shim de Corepack con la versión `10.28.2`. Consulta la [preparación local](../../README.md#preparación-local) si necesitas habilitar el shim.

```sh
node --version
corepack --version
command -v pnpm
pnpm --version
pnpm install --frozen-lockfile
git config --local --get core.hooksPath
```

En un checkout de desarrollo, `prepare` configura `.husky/_` como ruta local de hooks. En CI (variable `CI` no vacía y distinta de `false`), en instalaciones de producción (`pnpm install --prod` o `NODE_ENV=production`), fuera de un checkout Git o con `HUSKY=0`, `prepare` termina antes de cargar Husky. Un fallo inesperado de instalación falla también en `prepare`. [Guía oficial de Husky](https://typicode.github.io/husky/how-to.html).

## Comprobaciones

| Hook         | Comandos                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------- |
| `pre-commit` | `pnpm lint`, `pnpm format:check` y `pnpm exec vitest run packages/conversation/test`      |
| `pre-push`   | `pnpm check`, que ejecuta typecheck y la suite determinista de Vitest con cobertura y TSR |

Ambos hooks comprueban el árbol de trabajo actual. Si hay cambios sin preparar o se envían referencias distintas de la que está activa, el contenido del árbol puede diferir del commit. Los hooks no reescriben archivos ni alteran el índice. Ejecuta `pnpm verify` para añadir la comprobación de mutación y reproducir el workflow.

## Reproducción RED → GREEN

Ejecuta el bloque desde la raíz con el cambio ya incluido en `HEAD` y el entorno de desarrollo preparado. El único destino de los pushes es un repositorio bare dentro del directorio temporal.

```sh
(
  set -eu
  unset CI HUSKY NODE_ENV
  source_repo=$(git rev-parse --show-toplevel)
  candidate=$(git rev-parse HEAD)
  base=6aad865fc02d0be201113ae20b43e1ac55bb095e
  tmp_dir=$(mktemp -d)
  trap 'rm -rf "$tmp_dir"' EXIT

  make_checkout() {
    git clone --quiet --no-local "$source_repo" "$tmp_dir/$1"
    git -C "$tmp_dir/$1" switch --quiet --detach "$2"
    git -C "$tmp_dir/$1" config user.name 'GEN-106 Test'
    git -C "$tmp_dir/$1" config user.email 'gen106@example.invalid'
    git -C "$tmp_dir/$1" config commit.gpgsign false
  }

  invalid_format() {
    printf '%s\n' 'export const gen106Invalid = {enabled:true};' > "$fixture"
    git add "$fixture"
  }

  invalid_type() {
    printf '%s\n' "export const gen106Invalid: number = 'texto';" > "$fixture"
    git add "$fixture"
  }

  fixture=packages/conversation/src/gen-106-invalid.ts
  remote="$tmp_dir/remote.git"
  git init --quiet --bare "$remote"

  # RED. La revisión base admite ambos casos inválidos.
  make_checkout baseline "$base"
  cd "$tmp_dir/baseline"
  invalid_format
  git commit -m 'GEN-106 RED formato'
  invalid_type
  git commit -m 'GEN-106 RED tipos'
  git push "$remote" HEAD:refs/heads/red
  test "$(git --git-dir="$remote" rev-parse refs/heads/red)" = "$(git rev-parse HEAD)"

  # GREEN. El formato inválido impide crear un commit y conserva el índice.
  make_checkout candidate "$candidate"
  cd "$tmp_dir/candidate"
  pnpm install --frozen-lockfile
  test "$(git config --local --get core.hooksPath)" = .husky/_
  invalid_format
  staged_blob=$(git rev-parse ":$fixture")
  if git commit -m 'GEN-106 formato inválido' > "$tmp_dir/commit.log" 2>&1; then
    exit 1
  fi
  grep -F 'Code style issues found' "$tmp_dir/commit.log"
  test "$(git rev-parse HEAD)" = "$candidate"
  test "$(git rev-parse ":$fixture")" = "$staged_blob"
  test "$(git hash-object "$fixture")" = "$staged_blob"

  # La fixture formateada pasa pre-commit, pero su error de tipos bloquea el push.
  invalid_type
  git commit -m 'GEN-106 fixture de tipos'
  if git push "$remote" HEAD:refs/heads/green > "$tmp_dir/push.log" 2>&1; then
    exit 1
  fi
  grep -F 'error TS2322' "$tmp_dir/push.log"
  test -z "$(git ls-remote "$remote" refs/heads/green)"

  git switch --quiet --detach "$candidate"
  git commit --allow-empty -m 'GEN-106 GREEN'
  test -z "$(git status --porcelain)"
  git push "$remote" HEAD:refs/heads/green
  test "$(git --git-dir="$remote" rev-parse refs/heads/green)" = "$(git rev-parse HEAD)"

  # Una instalación en CI y otra sin metadatos Git no generan hooks.
  make_checkout ci "$candidate"
  cd "$tmp_dir/ci"
  CI=true pnpm install --frozen-lockfile
  test -z "$(git config --local --get core.hooksPath || :)"
  test ! -e .husky/_

  mkdir "$tmp_dir/no-git"
  git -C "$source_repo" archive "$candidate" | tar -x -C "$tmp_dir/no-git"
  cd "$tmp_dir/no-git"
  pnpm install --frozen-lockfile
  test ! -e .husky/_

  make_checkout production "$candidate"
  cd "$tmp_dir/production"
  pnpm install --prod --frozen-lockfile
  test ! -e node_modules/husky
  test ! -e .husky/_

  # Un error real al escribir la configuración de Git se propaga.
  cd "$tmp_dir/ci"
  : > .git/config.lock
  if pnpm run prepare > "$tmp_dir/prepare.log" 2>&1; then
    exit 1
  fi
  grep -F 'Husky installation failed:' "$tmp_dir/prepare.log"
  test ! -e .husky/_
)
```

## Resultados

En la revisión base, Git aceptó el commit con formato inválido y el push con un error de tipos. Con los hooks activados, Prettier bloqueó el commit sin modificar el índice y TypeScript bloqueó el push con `TS2322` sin crear la referencia remota. El commit y push válidos pasaron. La instalación congelada omitió los hooks en CI, en producción y fuera de Git. Un bloqueo de la configuración de Git hizo fallar `prepare`.

`pnpm verify` pasó con las 20 pruebas existentes ejecutadas y aprobadas, TSR del 100 % y cero pruebas omitidas o pendientes. El archivo CORE existente mantuvo el 100 % en líneas, sentencias, funciones y ramas. Stryker eliminó los 21 mutantes y registró cero supervivientes.

La validación de hooks se limita a la terminal de Codex Cloud con Debian GNU/Linux 13 x86_64, Git 2.56.1, Node 24.22.3, Corepack 0.36.0 y pnpm 10.28.2.
