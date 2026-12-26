import process from 'node:process';
import { createConfiguredVoiceStream } from './infrastructure/voice/voice-configuration.js';
import { runApi } from './runtime.js';
import { createServer } from './server.js';

await runApi(async (shutdownTimeoutMs) => {
  const voice = createConfiguredVoiceStream(process.env, (usage) => {
    process.stderr.write(JSON.stringify({ event: 'gemini_live_usage', ...usage }) + '\n');
  });
  const dsn = process.env.SENTRY_DSN;
  if (dsn === undefined) return createServer(undefined, undefined, voice);

  const { createObservedServer } = await import('./sentry.js');
  return createObservedServer(dsn, shutdownTimeoutMs, undefined, voice);
}, process);
