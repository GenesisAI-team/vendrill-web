import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    allowOnly: false,
    include: ['packages/conversation/test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/conversation/src/**/*.ts'],
      reporter: ['text', 'json-summary'],
      thresholds: { perFile: true, lines: 100, statements: 100, branches: 100, functions: 100 },
    },
  },
});
