# ADR 0002 — Historial de llamadas en PostgreSQL con Drizzle

- **Estado** Propuesto para revisión humana
- **Alcance** H5 · [GEN-131](https://linear.app/genesisnavarra/issue/GEN-131)
- **Contratos de origen** [GEN-96 §§8–9](https://linear.app/genesisnavarra/issue/GEN-96), [GEN-115](../development/call-history-offline.md) y [GEN-122](../development/offline-sessions-http.md)

## Decisión

El paquete privado `@vendrill/history-db` contiene infraestructura PostgreSQL. Drizzle define el esquema tipado y aplica el SQL versionado. PostgreSQL comprueba integridad y aislamiento por fila. El paquete carece de dependencias del dominio y la API HTTP conserva su adaptador en memoria. La versión de referencia es PostgreSQL 17.10. Consulta las versiones de Drizzle ORM, Drizzle Kit y Postgres.js fijadas en el [manifiesto](../../packages/history-db/package.json).

| Tabla           | Responsabilidad                                                                      | Identidad y reintentos                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trainees`      | Identidad interna del comercial. Guarda UUID y fecha de alta.                        | PK UUID estable. La futura autenticación vinculará la identidad verificada con ese UUID.                                                              |
| `call_sessions` | Propietario, sector opcional, ciclo de vida, resultado comercial y motivo de cierre. | PK UUID y clave de inicio única por comercial. Una fila guarda el primer cierre aceptado y su clave dentro de la sesión.                              |
| `call_turns`    | Interlocutor, estado, marcas relativas y texto opcional.                             | PK UUID, clave de turno y posición únicas dentro de la sesión. El orden de lectura es `start_ms, position`.                                           |
| `call_events`   | Eventos tipados de ciclo de vida y del cliente simulado, en orden de registro.       | PK UUID, clave de evento y posición únicas dentro de la sesión. El índice parcial limita a uno por sesión el inicio, el cierre y el registro de cita. |

Todas las claves primarias son UUID generados por PostgreSQL, con opción de proporcionar un UUID existente al importar datos. Las claves opacas de reintento admiten hasta 200 caracteres y exigen contenido distinto de espacio. Las marcas absolutas usan `timestamptz` y representan instantes. El entorno de referencia usa UTC para la representación SQL. Los turnos usan milisegundos relativos de 0 a `Number.MAX_SAFE_INTEGER`, inclusive, y admiten fin igual al inicio. Las posiciones son enteros positivos. El índice de sesiones cubre el listado por comercial, del inicio más reciente con desempate por ID. Los índices de turno y las restricciones únicas cubren el detalle, las posiciones y los reintentos.

Una sesión `open` tiene los tres campos de cierre nulos. Una sesión `closed` debe tener motivo, clave e instante de cierre igual o posterior al inicio. El resultado comercial se conserva separado del cierre de transporte. La FK compuesta de turnos y eventos exige el mismo comercial que la sesión. Las FKs restringen el borrado del padre mientras existan referencias. Los enums limitan los valores sin trasladar a SQL las transiciones del simulador.

En el futuro, el repositorio de GEN-133 debe ejecutar el cierre, sus turnos y eventos de manera atómica y serializar escrituras que compitan por la misma sesión, por ejemplo bloqueando su fila en la transacción. Las claves únicas resuelven colisiones. El repositorio decide si dos solicitudes con la misma clave tienen contenido equivalente y devuelve el resultado original o conflicto. También impide escrituras posteriores al cierre y conserva la diferencia entre acuerdo y cita registrada. El esquema por sí solo admite escrituras directas que omitirían esas reglas de aplicación.

## Aislamiento

La migración 0001 instala políticas RLS con `USING` y `WITH CHECK` en las cuatro tablas. La sesión SQL obtiene el UUID de `vendrill.trainee_id` con alcance de transacción. Un valor ausente o vacío excluye todas las filas. El rol de aplicación tendrá permisos DML explícitos y carecerá de privilegios de propietario, superusuario o `BYPASSRLS`. La conexión la controla un backend de confianza. GEN-153 debe autenticar al comercial y el backend debe seleccionar el UUID verificado antes de iniciar operaciones de historial. Un cliente con acceso SQL directo y permisos DML podría cambiar el ajuste de sesión, por lo que este diseño requiere que el rol de aplicación quede reservado al backend.

0000 crea las tablas y 0001 activa y fuerza RLS. Se aplica la cadena completa antes de conceder acceso al rol de aplicación. Drizzle Kit refleja las políticas y la activación RLS en su snapshot. Las sentencias `FORCE ROW LEVEL SECURITY` están en SQL versionado porque la declaración de Drizzle de este paquete solo genera `ENABLE`. Las pruebas ejercen también el límite de propiedad con una FK compuesta y comprueban que el ajuste local se limpia al cerrar o revertir la transacción.

## Evolución

Un resultado de evaluación o coaching podrá referenciar la sesión y su comercial, con su propia versión y clave idempotente. El procesamiento posterior al cierre tendrá su ciclo y reintentos en una entrega separada. El esquema actual contiene texto opcional del historial. El audio requiere un almacenamiento y una política de retención independientes. El [runbook local](../development/history-postgresql-local.md) documenta la operación, la copia y la restauración.
