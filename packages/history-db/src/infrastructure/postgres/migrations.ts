import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import type { Sql } from 'postgres';

const defaultMigrationsFolder = fileURLToPath(new URL('../../../drizzle/', import.meta.url));

export function migrateHistoryDatabase(client: Sql, migrationsFolder = defaultMigrationsFolder) {
  return migrate(drizzle(client), {
    migrationsFolder,
    migrationsSchema: 'call_history_migrations',
  });
}
