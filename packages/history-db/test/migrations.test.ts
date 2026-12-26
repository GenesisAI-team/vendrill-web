import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { promisify } from 'node:util';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import { callTurns } from '../src/infrastructure/postgres/schema.ts';
import { migrateHistoryDatabase } from '../src/infrastructure/postgres/migrations.ts';

const databaseUrl = process.env.HISTORY_DATABASE_URL;
assert.ok(databaseUrl, 'Run pnpm test:postgres to start an ephemeral PostgreSQL server');
const migrationsFolder = 'drizzle';
const salespersonA = '10000000-0000-4000-8000-000000000001';
const salespersonB = '10000000-0000-4000-8000-000000000002';
const sessionA = '20000000-0000-4000-8000-000000000001';
const sessionB = '20000000-0000-4000-8000-000000000002';
const runtimeRole = 'gen131_history_runtime';
const clientOptions = { max: 1, onnotice: () => undefined };
const journalPath = 'meta/_journal.json';

interface MigrationJournal {
  entries: { tag: string; when: number; idx: number; version: string; breakpoints: boolean }[];
}

async function readJournal(): Promise<MigrationJournal> {
  return JSON.parse(await readFile(join(migrationsFolder, journalPath), 'utf8'));
}

async function seed(sql: Sql) {
  await sql`
    INSERT INTO call_history.trainees (id) VALUES (${salespersonA}), (${salespersonB})
  `;
  await sql`
    INSERT INTO call_history.call_sessions (id, trainee_id, start_key)
    VALUES (${sessionA}, ${salespersonA}, 'start'), (${sessionB}, ${salespersonB}, 'start')
  `;
  await sql`
    INSERT INTO call_history.call_turns
      (session_id, trainee_id, turn_key, position, speaker, status, start_ms, end_ms, text)
    VALUES (${sessionA}, ${salespersonA}, 'turn-1', 1, 'salesperson', 'completed', 10, 20, 'Prueba'),
           (${sessionB}, ${salespersonB}, 'turn-1', 1, 'customer', 'interrupted', 0, 0, NULL)
  `;
  await sql`
    INSERT INTO call_history.call_events (session_id, trainee_id, event_key, position, kind)
    VALUES (${sessionA}, ${salespersonA}, 'event-1', 1, 'appointment-agreed'),
           (${sessionB}, ${salespersonB}, 'event-1', 1, 'call-started')
  `;
}

test('instala el historial desde cero y protege el contrato PostgreSQL', async (t) => {
  const sql = postgres(databaseUrl, clientOptions);
  t.after(() => sql.end());
  const cli = spawnSync(process.execPath, ['src/infrastructure/postgres/migrate-cli.ts'], {
    encoding: 'utf8',
    timeout: 15_000,
  });
  assert.ifError(cli.error);
  assert.equal(cli.status, 0, cli.stderr);
  await migrateHistoryDatabase(sql);

  const names = await sql`
    SELECT tablename FROM pg_tables WHERE schemaname = 'call_history' ORDER BY tablename
  `;
  assert.deepEqual(
    names.map(({ tablename }) => tablename),
    ['call_events', 'call_sessions', 'call_turns', 'trainees'],
  );
  const [journal] =
    await sql`SELECT count(*)::int AS count FROM call_history_migrations.__drizzle_migrations`;
  assert.equal(journal.count, (await readJournal()).entries.length);
  await seed(sql);

  await t.test('Drizzle lee el turno a través del esquema tipado', async () => {
    const rows = await drizzle(sql)
      .select({ key: callTurns.turnKey, startMs: callTurns.startMs, endMs: callTurns.endMs })
      .from(callTurns)
      .where(and(eq(callTurns.traineeId, salespersonA), eq(callTurns.sessionId, sessionA)));
    assert.deepEqual(rows, [{ key: 'turn-1', startMs: 10, endMs: 20 }]);
  });

  await t.test('UUID, marcas UTC, orden relativo y cierre coherente', async () => {
    const [identity] = await sql`INSERT INTO call_history.trainees DEFAULT VALUES RETURNING id,
      pg_typeof(created_at)::text AS timestamp_type`;
    assert.match(identity.id, /^[\da-f-]{36}$/u);
    assert.equal(identity.timestamp_type, 'timestamp with time zone');
    await sql`
      INSERT INTO call_history.call_turns
        (session_id, trainee_id, turn_key, position, speaker, status, start_ms, end_ms)
      VALUES (${sessionA}, ${salespersonA}, 'turn-2', 2, 'customer', 'failed', 10, 10),
             (${sessionA}, ${salespersonA}, 'turn-3', 3, 'customer', 'completed', 0, 2)
    `;
    const ordered = await sql`
      SELECT turn_key FROM call_history.call_turns WHERE session_id = ${sessionA}
      ORDER BY start_ms, position
    `;
    assert.deepEqual(
      ordered.map(({ turn_key }) => turn_key),
      ['turn-3', 'turn-1', 'turn-2'],
    );
    await assert.rejects(
      sql`
      UPDATE call_history.call_sessions SET status = 'closed' WHERE id = ${sessionA}
    `,
      { code: '23514', constraint_name: 'call_sessions_close_state' },
    );
    await assert.rejects(
      sql`
      UPDATE call_history.call_sessions SET status = 'closed', close_key = 'close',
        close_reason = 'transport-local', closed_at = started_at - interval '1 second'
      WHERE id = ${sessionA}
    `,
      { code: '23514', constraint_name: 'call_sessions_close_state' },
    );
    const [closed] = await sql`
      UPDATE call_history.call_sessions SET status = 'closed', close_key = 'close',
        close_reason = 'transport-local', closed_at = started_at, outcome = 'appointment-agreed'
      WHERE id = ${sessionA} RETURNING status, outcome, close_reason
    `;
    assert.deepEqual(closed, {
      status: 'closed',
      outcome: 'appointment-agreed',
      close_reason: 'transport-local',
    });
  });

  await t.test('claves idempotentes, FKs, rangos y rollback', async () => {
    await assert.rejects(
      sql`
      INSERT INTO call_history.call_sessions (trainee_id, start_key) VALUES (${salespersonA}, 'start')
    `,
      { code: '23505', constraint_name: 'call_sessions_trainee_start_key' },
    );
    await assert.rejects(
      sql`
      INSERT INTO call_history.call_turns
        (session_id, trainee_id, turn_key, position, speaker, status, start_ms, end_ms)
      VALUES (${sessionA}, ${salespersonA}, 'turn-1', 4, 'customer', 'failed', 0, 0)
    `,
      { code: '23505', constraint_name: 'call_turns_session_turn_key' },
    );
    await assert.rejects(
      sql`
      INSERT INTO call_history.call_turns
        (session_id, trainee_id, turn_key, position, speaker, status, start_ms, end_ms)
      VALUES (${sessionA}, ${salespersonA}, 'range', 4, 'customer', 'failed', 0, 9007199254740992)
    `,
      { code: '23514', constraint_name: 'call_turns_relative_time' },
    );
    await assert.rejects(
      sql`
      INSERT INTO call_history.call_turns
        (session_id, trainee_id, turn_key, position, speaker, status, start_ms, end_ms)
      VALUES (${sessionA}, ${salespersonA}, 'range', 4, 'customer', 'failed', 1, 0)
    `,
      { code: '23514', constraint_name: 'call_turns_relative_time' },
    );
    await assert.rejects(
      sql`
      INSERT INTO call_history.call_events (session_id, trainee_id, event_key, position, kind)
      VALUES (${sessionA}, ${salespersonB}, 'foreign', 3, 'call-started')
    `,
      { code: '23503', constraint_name: 'call_events_session_owner_fk' },
    );
    await assert.rejects(
      sql`
      INSERT INTO call_history.call_events (session_id, trainee_id, event_key, position, kind)
      VALUES (${sessionA}, ${salespersonA}, 'foreign', 3, 'invalid-kind')
    `,
      { code: '22P02' },
    );
    await assert.rejects(
      sql.begin(async (tx) => {
        await tx`
        INSERT INTO call_history.call_events (session_id, trainee_id, event_key, position, kind)
        VALUES (${sessionA}, ${salespersonA}, 'rollback', 3, 'call-closed')
      `;
        await tx`
        INSERT INTO call_history.call_events (session_id, trainee_id, event_key, position, kind)
        VALUES (${sessionA}, ${salespersonA}, 'event-1', 4, 'call-closed')
      `;
      }),
      { code: '23505', constraint_name: 'call_events_session_event_key' },
    );
    const [rolledBack] = await sql`
      SELECT count(*)::int AS count FROM call_history.call_events WHERE event_key = 'rollback'
    `;
    assert.equal(rolledBack.count, 0);
  });

  await t.test(
    'RLS filtra lecturas y escrituras y limpia el ámbito al cerrar la transacción',
    async () => {
      await sql`CREATE ROLE ${sql(runtimeRole)} NOLOGIN NOSUPERUSER NOBYPASSRLS`;
      await sql`GRANT USAGE ON SCHEMA call_history TO ${sql(runtimeRole)}`;
      await sql`
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA call_history TO ${sql(runtimeRole)}
    `;
      await sql`SET ROLE ${sql(runtimeRole)}`;
      try {
        assert.equal((await sql`SELECT id FROM call_history.call_sessions`).length, 0);
        await sql.begin(async (tx) => {
          await tx`SELECT set_config('vendrill.trainee_id', ${salespersonA}, true)`;
          assert.deepEqual(
            [...(await tx`SELECT id FROM call_history.trainees`)],
            [{ id: salespersonA }],
          );
          assert.deepEqual(
            [...(await tx`SELECT id FROM call_history.call_sessions`)],
            [{ id: sessionA }],
          );
          const turns = await tx`SELECT DISTINCT session_id FROM call_history.call_turns`;
          const events = await tx`SELECT DISTINCT session_id FROM call_history.call_events`;
          assert.deepEqual([...turns], [{ session_id: sessionA }]);
          assert.deepEqual([...events], [{ session_id: sessionA }]);
          assert.equal(
            (await tx`DELETE FROM call_history.call_events WHERE session_id = ${sessionB}`).count,
            0,
          );
          assert.equal(
            (
              await tx`UPDATE call_history.call_sessions SET outcome = 'refused' WHERE id = ${sessionB}`
            ).count,
            0,
          );
        });
        assert.equal((await sql`SELECT id FROM call_history.call_sessions`).length, 0);
        await assert.rejects(
          sql.begin(async (tx) => {
            await tx`SELECT set_config('vendrill.trainee_id', ${salespersonB}, true)`;
            assert.deepEqual(
              [...(await tx`SELECT id FROM call_history.call_sessions`)],
              [{ id: sessionB }],
            );
            await tx`
          INSERT INTO call_history.call_events (session_id, trainee_id, event_key, position, kind)
          VALUES (${sessionA}, ${salespersonA}, 'cross-owner', 5, 'call-closed')
        `;
          }),
          { code: '42501' },
        );
        await assert.rejects(
          sql.begin(async (tx) => {
            await tx`SELECT set_config('vendrill.trainee_id', ${salespersonB}, true)`;
            await tx`
          INSERT INTO call_history.call_turns
            (session_id, trainee_id, turn_key, position, speaker, status, start_ms, end_ms)
          VALUES (${sessionA}, ${salespersonB}, 'cross-owner', 5, 'customer', 'failed', 0, 0)
        `;
          }),
          { code: '23503', constraint_name: 'call_turns_session_owner_fk' },
        );
        assert.equal((await sql`SELECT id FROM call_history.call_sessions`).length, 0);
      } finally {
        await sql`RESET ROLE`;
      }
    },
  );
});

test('la segunda migración conserva filas pobladas con la primera', async (t) => {
  const admin = postgres(databaseUrl, clientOptions);
  t.after(() => admin.end());
  await admin`CREATE DATABASE gen131_upgrade`;
  const upgradeUrl = new URL(databaseUrl);
  upgradeUrl.pathname = '/gen131_upgrade';
  const sql = postgres(upgradeUrl.href, clientOptions);
  t.after(() => sql.end());
  const firstMigration = await mkdtemp(join(tmpdir(), 'vendrill-history-upgrade-'));
  t.after(() => rm(firstMigration, { recursive: true, force: true }));
  await mkdir(join(firstMigration, 'meta'));
  const journal = await readJournal();
  journal.entries = journal.entries.slice(0, 1);
  const filename = `${journal.entries[0].tag}.sql`;
  await writeFile(join(firstMigration, journalPath), JSON.stringify(journal));
  await writeFile(join(firstMigration, filename), await readFile(join(migrationsFolder, filename)));
  await migrateHistoryDatabase(sql, firstMigration);
  await seed(sql);
  const snapshot = () => sql`
    SELECT
      (SELECT jsonb_agg(to_jsonb(row_data) ORDER BY id) FROM call_history.trainees row_data) AS trainees,
      (SELECT jsonb_agg(to_jsonb(row_data) ORDER BY id) FROM call_history.call_sessions row_data) AS sessions,
      (SELECT jsonb_agg(to_jsonb(row_data) ORDER BY id) FROM call_history.call_turns row_data) AS turns,
      (SELECT jsonb_agg(to_jsonb(row_data) ORDER BY id) FROM call_history.call_events row_data) AS events
  `;
  const before = await snapshot();
  await migrateHistoryDatabase(sql);
  assert.deepEqual(await snapshot(), before);
  const settings = await sql`
    SELECT relrowsecurity, relforcerowsecurity FROM pg_class
    WHERE relnamespace = 'call_history'::regnamespace AND relkind = 'r'
  `;
  assert.equal(settings.length, 4);
  assert.ok(
    settings.every(
      ({ relrowsecurity, relforcerowsecurity }) => relrowsecurity && relforcerowsecurity,
    ),
  );
});

test('un fallo de DDL revierte la migración pendiente y su registro', async (t) => {
  const admin = postgres(databaseUrl, clientOptions);
  t.after(() => admin.end());
  await admin`CREATE DATABASE gen131_rollback`;
  const rollbackUrl = new URL(databaseUrl);
  rollbackUrl.pathname = '/gen131_rollback';
  const sql = postgres(rollbackUrl.href, clientOptions);
  t.after(() => sql.end());
  await migrateHistoryDatabase(sql);
  const temporary = await mkdtemp(join(tmpdir(), 'vendrill-history-rollback-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  await cp(migrationsFolder, temporary, { recursive: true });
  const journal = await readJournal();
  const last = journal.entries.at(-1);
  assert.ok(last);
  const tag = 'test_failing_ddl';
  journal.entries.push({ ...last, tag, when: last.when + 1, idx: last.idx + 1 });
  await writeFile(join(temporary, journalPath), JSON.stringify(journal));
  await writeFile(
    join(temporary, `${tag}.sql`),
    `CREATE TABLE call_history.test_failing_ddl (id integer);
--> statement-breakpoint
SELECT 1 / 0;`,
  );
  await assert.rejects(
    migrateHistoryDatabase(sql, temporary),
    (error: unknown) =>
      error instanceof Error &&
      error.cause instanceof postgres.PostgresError &&
      error.cause.code === '22012',
  );
  const [state] = await sql`
    SELECT to_regclass('call_history.test_failing_ddl') AS leftover,
    (SELECT count(*)::int FROM call_history_migrations.__drizzle_migrations) AS migrations
  `;
  assert.equal(state.leftover, null);
  assert.equal(state.migrations, last.idx + 1);
});

test('el CLI protege los diagnósticos y valida antes de abrir un socket IPv6', async (t) => {
  let connections = 0;
  const server = createServer((socket) => {
    connections++;
    socket.destroy();
  });
  server.listen(0, '::1');
  await once(server, 'listening');
  t.after(() => promisify(server.close.bind(server))());
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const local = `postgresql://tester:dato-de-prueba@[::1]:${address.port}/history`;
  const run = (input: string) =>
    promisify(execFile)(process.execPath, ['src/infrastructure/postgres/migrate-cli.ts'], {
      env: { ...process.env, HISTORY_DATABASE_URL: input },
      timeout: 10_000,
    });

  await assert.rejects(run(`${local}?ignored=true`), {
    code: 1,
    stdout: '',
    stderr:
      'Configura HISTORY_DATABASE_URL con usuario, contraseña, base y dirección loopback explícitos.\n',
  });
  assert.equal(connections, 0);
  await assert.rejects(run(local), {
    code: 1,
    stdout: '',
    stderr: 'Falló la migración del historial. Comprueba el servidor local y su registro.\n',
  });
  assert.ok(connections > 0);
});
