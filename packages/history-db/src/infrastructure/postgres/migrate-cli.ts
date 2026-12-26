import process from 'node:process';
import { runHistoryMigration } from './migrate-command.ts';

process.exitCode = await runHistoryMigration(process.env.HISTORY_DATABASE_URL);
