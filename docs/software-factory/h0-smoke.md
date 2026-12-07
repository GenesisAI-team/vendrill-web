# H0 · Prueba del flujo remoto (GEN-98)

Dot vincula la tarea de Linear con la rama `docs/GEN-98-validar-flujo-codex-cloud`.
Codex Cloud prepara en esa rama un cambio documental para su revisión en GitHub.

Antes de abrir la PR, `git diff --check origin/main...HEAD` comprueba el formato del diff
y `git diff --name-only origin/main...HEAD` permite verificar que solo figura este archivo.

La PR tiene como base `main`. La revisión y la decisión de fusionar quedan pendientes del equipo humano.
