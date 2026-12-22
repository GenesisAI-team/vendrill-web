import process from 'node:process';
import postgres from 'postgres';
import { migrateHistoryDatabase } from './migrations.ts';

function localDatabaseUrl(value: string | undefined) {
  const url = URL.parse(value ?? '');
  const isPostgres = url?.protocol === 'postgres:' || url?.protocol === 'postgresql:';
  if (
    !url ||
    !isPostgres ||
    !['127.0.0.1', '[::1]'].includes(url.hostname) ||
    !url.username ||
    url.pathname.length <= 1 ||
    url.search ||
    url.hash
  ) {
    return undefined;
  }
  return url.href;
}

const connection = localDatabaseUrl(process.env.HISTORY_DATABASE_URL);
if (!connection) {
  console.error(
    'Configura HISTORY_DATABASE_URL con un usuario, base y dirección loopback explícitos.',
  );
  process.exitCode = 1;
} else {
  const client = postgres(connection, { max: 1, connect_timeout: 5, onnotice: () => undefined });
  try {
    await migrateHistoryDatabase(client);
    console.log('Migraciones del historial aplicadas.');
  } catch {
    console.error('Falló la migración del historial. Comprueba el servidor local y su registro.');
    process.exitCode = 1;
  } finally {
    await client.end({ timeout: 5 });
  }
}
