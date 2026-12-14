import { EventEmitter } from 'node:events';
import type { ClientRequest, IncomingMessage } from 'node:http';
import https from 'node:https';
import { PassThrough } from 'node:stream';
import { setImmediate as reportingTurn } from 'node:timers/promises';
import { createTransport, getGlobalScope, isInitialized } from '@sentry/node';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createObservedServer } from '../src/sentry.js';
import { deferred } from './fixtures/deferred.js';

describe('Sentry envelopes in memory', () => {
  let server: FastifyInstance | undefined;

  const syntheticDsn = 'https://00000000000000000000000000000000@o1.ingest.de.sentry.io/42';

  afterEach(async () => {
    await server?.close();
    server = undefined;
    getGlobalScope().setUser(null);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function start(
    receive: (body: string | Uint8Array, signal: AbortSignal) => void | Promise<void>,
  ) {
    server = createObservedServer(syntheticDsn, 50, (options, signal) =>
      createTransport(options, async ({ body }) => {
        await receive(body, signal);
        return {};
      }),
    );
    return addSyntheticFailure(server);
  }

  function addSyntheticFailure(app: FastifyInstance) {
    return app.post('/synthetic-url', () => {
      throw new Error('synthetic-internal-error');
    });
  }

  it.each([
    '',
    syntheticDsn + '\n',
    syntheticDsn.replace('https:', 'http:'),
    syntheticDsn.replace('sentry.io', 'sentry.io.example.invalid'),
    syntheticDsn.replace('o1.ingest.de', 'example.ingest.de'),
    syntheticDsn.replace('ingest.de', 'ingest.eu'),
    syntheticDsn.replace('@', ':secret@'),
    syntheticDsn.replace('/42', ':443/42'),
    syntheticDsn.replace('/42', '/path/42'),
    syntheticDsn.replace('/42', '/0'),
    syntheticDsn + '?forward=example.invalid',
    syntheticDsn + '#redirect',
  ])('rejects a DSN outside the accepted format before creating a transport (%#)', (dsn) => {
    const transport = vi.fn();
    expect(() => createObservedServer(dsn, 50, transport)).toThrow(
      'Invalid SENTRY_DSN configuration',
    );
    expect(transport).not.toHaveBeenCalled();
  });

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
      const started = deferred<AbortSignal>();
      const pending = deferred<void>();
      const app = start((_body, signal) => {
        started.resolve(signal);
        if (mode === 'throws') throw new Error('synthetic transport exception');
        return pending.promise;
      });

      const response = app.inject({ method: 'POST', url: '/synthetic-url', payload: {} });
      const signal = await started.promise;
      await expect(response).resolves.toMatchObject({
        statusCode: 500,
        body: '{"error":"Internal Server Error"}',
      });
      await expect(app.close()).resolves.toBeUndefined();
      expect(signal.aborted).toBe(true);

      if (mode === 'resolves late') pending.resolve();
      if (mode === 'rejects late') pending.reject(new Error('synthetic transport rejection'));
      await reportingTurn();
    },
    1_000,
  );

  it('posts only to the SDK envelope URL and does not follow a redirect', async () => {
    const response = Object.assign(new PassThrough(), {
      statusCode: 302,
      headersDistinct: { location: ['https://redirect.invalid/'], 'retry-after': ['1'] },
    });
    const end = vi.fn(() => response.end());
    const outbound = Object.assign(new EventEmitter(), { end });
    const post = vi.spyOn(https, 'request').mockImplementation((_url, _options, callback) => {
      callback?.(response as unknown as IncomingMessage);
      return outbound as unknown as ClientRequest;
    });
    server = addSyntheticFailure(createObservedServer(syntheticDsn, 200));

    expect((await server.inject({ method: 'POST', url: '/synthetic-url' })).statusCode).toBe(500);
    await reportingTurn();
    await server.close();

    expect(post).toHaveBeenCalledTimes(1);
    const [url, options] = post.mock.calls[0];
    const destination = new URL(String(url));
    expect(destination.origin + destination.pathname).toBe(
      'https://o1.ingest.de.sentry.io/api/42/envelope/',
    );
    expect(destination.searchParams.get('sentry_key')).toBe('00000000000000000000000000000000');
    expect(options).toMatchObject({
      method: 'POST',
      agent: false,
      rejectUnauthorized: true,
      headers: { 'content-type': 'application/x-sentry-envelope' },
    });
    expect(end).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('http_handler_failure'));
  });

  it('aborts a stalled HTTPS request on its own deadline while the API stays live', async () => {
    const aborted = deferred<void>();
    const outbound = Object.assign(new EventEmitter(), { end: vi.fn() });
    vi.spyOn(https, 'request').mockImplementation((_url, options) => {
      options?.signal?.addEventListener('abort', () => {
        outbound.emit('error', new Error('synthetic request abort'));
        aborted.resolve();
      });
      return outbound as unknown as ClientRequest;
    });
    server = addSyntheticFailure(createObservedServer(syntheticDsn, 200));

    expect((await server.inject({ method: 'POST', url: '/synthetic-url' })).statusCode).toBe(500);
    await aborted.promise;
    expect((await server.inject('/health/live')).statusCode).toBe(200);
    await expect(server.close()).resolves.toBeUndefined();
  }, 3_000);

  it('aborts pending telemetry instead of waiting when the runtime has a 1 ms budget', async () => {
    const started = deferred<AbortSignal>();
    server = addSyntheticFailure(
      createObservedServer(syntheticDsn, 1, (options, signal) =>
        createTransport(options, () => {
          started.resolve(signal);
          return deferred<never>().promise;
        }),
      ),
    );

    expect((await server.inject({ method: 'POST', url: '/synthetic-url' })).statusCode).toBe(500);
    const signal = await started.promise;
    await expect(server.close()).resolves.toBeUndefined();
    expect(signal.aborted).toBe(true);
  }, 1_000);
});
