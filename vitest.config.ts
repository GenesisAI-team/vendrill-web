import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const important = { lines: 80, statements: 80, branches: 80, functions: 80 };
const core = { lines: 100, statements: 100, branches: 100, functions: 100 };

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@vendrill\/conversation$/,
        replacement: fileURLToPath(
          new URL('./packages/conversation/src/index.ts', import.meta.url),
        ),
      },
    ],
  },
  test: {
    allowOnly: false,
    include: [
      'packages/conversation/test/**/*.test.ts',
      'apps/api/test/**/*.test.ts',
      'packages/history-db/test/unit/**/*.test.ts',
    ],
    coverage: {
      provider: 'v8',
      include: [
        'packages/conversation/src/**/*.ts',
        'apps/api/src/**/*.ts',
        'packages/history-db/src/infrastructure/postgres/migrate-command.ts',
      ],
      exclude: ['apps/api/src/main.ts'],
      reporter: ['text', 'json-summary'],
      thresholds: {
        perFile: true,
        ...important,
        'packages/conversation/src/**/*.ts': core,
        'apps/api/src/application/offline-sessions.ts': core,
        'apps/api/src/application/voice/offline-voice-call.ts': core,
        'apps/api/src/application/voice/offline-voice-stream.ts': core,
        'apps/api/src/infrastructure/voice/gemini-live-pcm.ts': core,
      },
    },
  },
});
