import process from 'node:process';
import { runApi } from './runtime.js';
import { createServer } from './server.js';

await runApi(async (shutdownTimeoutMs) => {
  const dsn = process.env.SENTRY_DSN;
  if (dsn === undefined) return createServer();

  const { createObservedServer } = await import('./sentry.js');
  return createObservedServer(dsn, shutdownTimeoutMs);
}, process);
