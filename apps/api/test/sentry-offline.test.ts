import { setImmediate as reportingTurn } from 'node:timers/promises';
import { getGlobalScope, isInitialized } from '@sentry/node';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOfflineSentry } from '../src/sentry-offline.js';
import { createServer } from '../src/server.js';
import { deferred } from './fixtures/deferred.js';

describe('Sentry envelopes in memory', () => {
  let server: FastifyInstance | undefined;
  let sentry: ReturnType<typeof createOfflineSentry> | undefined;

  afterEach(async () => {
    await server?.close();
    await sentry?.close(25);
    server = undefined;
    sentry = undefined;
    getGlobalScope().setUser(null);
    vi.unstubAllEnvs();
  });

  function start(receive: Parameters<typeof createOfflineSentry>[0]) {
    sentry = createOfflineSentry(receive);
    server = createServer(sentry.report);
    server.post('/synthetic-url', () => {
      throw new Error('synthetic-internal-error');
    });
    return server;
  }

  it('serializes exactly one minimal event for a 500 with synthetic private data', async () => {
    vi.stubEnv('SENTRY_DSN', 'https://synthetic-env-key@synthetic-env.invalid/42');
    vi.stubEnv('SENTRY_RELEASE', 'synthetic-env-release');
    vi.stubEnv('SENTRY_ENVIRONMENT', 'synthetic-env-name');
    getGlobalScope().setUser({ email: 'synthetic-user@example.invalid', ip_address: '192.0.2.42' });
    const envelopes: (string | Uint8Array)[] = [];
    const app = start((body) => {
      envelopes.push(body);
    });

    const response = await app.inject({
      method: 'POST',
      url: '/synthetic-url?query=synthetic-query',
      headers: {
        authorization: 'Bearer synthetic-secret',
        'x-test-header': 'synthetic-header',
        'content-type': 'application/json',
      },
      payload: { text: 'synthetic-text', prompt: 'synthetic-prompt', body: 'synthetic-body' },
    });

    expect(response).toMatchObject({ statusCode: 500, body: '{"error":"Internal Server Error"}' });
    await reportingTurn();
    expect(isInitialized()).toBe(false);
    expect(envelopes).toHaveLength(1);
    const body = envelopes[0];
    const serialized = typeof body === 'string' ? body : new TextDecoder().decode(body);
    expect(serialized).not.toMatch(/synthetic-|192\.0\.2\.42/);
    const lines = serialized.split('\n');
    expect(lines).toHaveLength(3);
    const [header, item, event] = lines.map((line) => JSON.parse(line));
    expect(header).toEqual({
      event_id: expect.stringMatching(/^[\da-f]{32}$/),
      sent_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      sdk: { name: 'sentry.javascript.node', version: '11.27.0' },
    });
    expect(item).toEqual({ type: 'event' });
    expect(event).toEqual({
      event_id: header.event_id,
      message: 'http_handler_failure',
      sdk: {
        name: 'sentry.javascript.node',
        version: '11.27.0',
        packages: [{ name: 'npm:@sentry/node', version: '11.27.0' }],
        integrations: [],
      },
    });
  });

  it('keeps liveness, malformed JSON and missing routes out of the transport', async () => {
    const receive = vi.fn();
    const app = start(receive);
    expect((await app.inject('/health/live')).statusCode).toBe(200);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/synthetic-url',
          headers: { 'content-type': 'application/json' },
          payload: '{',
        })
      ).statusCode,
    ).toBe(400);
    expect((await app.inject('/missing')).statusCode).toBe(404);
    await reportingTurn();
    expect(receive).not.toHaveBeenCalled();
  });

  it.each(['throws', 'resolves late', 'rejects late', 'never settles'])(
    'returns 500 and closes while the in-memory receiver %s',
    async (mode) => {
      const started = deferred<void>();
      const pending = deferred<void>();
      const app = start(() => {
        started.resolve();
        if (mode === 'throws') throw new Error('synthetic transport exception');
        return pending.promise;
      });

      const response = app.inject({ method: 'POST', url: '/synthetic-url', payload: {} });
      await started.promise;
      await expect(response).resolves.toMatchObject({
        statusCode: 500,
        body: '{"error":"Internal Server Error"}',
      });
      await expect(app.close()).resolves.toBeUndefined();

      if (mode === 'resolves late') pending.resolve();
      if (mode === 'rejects late') pending.reject(new Error('synthetic transport rejection'));
      await reportingTurn();
      if (mode === 'never settles') {
        const close = sentry?.close(25);
        sentry = undefined;
        await expect(close).resolves.toBe(false);
      }
    },
    1_000,
  );
});
