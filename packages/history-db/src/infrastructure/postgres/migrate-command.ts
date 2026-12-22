import postgres from 'postgres';
import { migrateHistoryDatabase } from './migrations.ts';

function localConnectionOptions(value: string | undefined) {
  const url = URL.parse(value ?? '');
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['127.0.0.1', '[::1]'].includes(url.hostname) ||
    !url.username ||
    !url.password ||
    url.pathname.length <= 1 ||
    url.href.includes('?') ||
    url.href.includes('#')
  ) {
    return undefined;
  }

  try {
    return {
      // Postgres.js splits scalar hosts on colons, so use arrays to preserve IPv6.
      host: [url.hostname === '[::1]' ? '::1' : url.hostname],
      port: [url.port ? Number(url.port) : 5432],
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
    };
  } catch {
    return undefined;
  }
}

export async function runHistoryMigration(value: string | undefined): Promise<number> {
  const options = localConnectionOptions(value);
  if (!options) {
    console.error(
      'Configura HISTORY_DATABASE_URL con usuario, contraseña, base y dirección loopback explícitos.',
    );
    return 1;
  }

  try {
    const connection = { ...options, max: 1, connect_timeout: 5, onnotice: () => undefined };
    // Postgres.js 3.4.11 accepts these arrays at runtime. Its input types list only scalars.
    const client = postgres(connection as unknown as postgres.Options<never>);
    try {
      await migrateHistoryDatabase(client);
    } finally {
      await client.end({ timeout: 5 });
    }
  } catch {
    console.error('Falló la migración del historial. Comprueba el servidor local y su registro.');
    return 1;
  }

  console.log('Migraciones del historial aplicadas.');
  return 0;
}
