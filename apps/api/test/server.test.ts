import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createServer, type HttpFailure, type ReportFailure } from '../src/server.js';

describe('HTTP presentation', () => {
  let server: FastifyInstance | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  function withSyntheticFailure(report?: ReportFailure) {
    const app = createServer(report);
    app.get('/test/failure', () => {
      throw new Error('synthetic internal detail');
    });
    return app;
  }

  it('builds without listening or registering process signal listeners', () => {
    const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
    server = createServer();
    expect(server.server.listening).toBe(false);
    expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual(before);
  });

  it('returns exactly the liveness contract', async () => {
    server = createServer();
    const response = await server.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']?.split(';')[0]).toBe('application/json');
    expect(response.body).toBe('{"status":"ok"}');
  });

  it.each([
    ['GET', '/missing'],
    ['HEAD', '/health/live'],
  ] as const)('responds with 404 to %s %s', async (method, url) => {
    const failures: HttpFailure[] = [];
    server = createServer((failure) => {
      failures.push(failure);
    });
    const response = await server.inject({ method, url });
    expect(response.statusCode).toBe(404);
    expect(failures).toEqual([]);
  });

  it('reports only the synthetic event once and returns a generic 500', async () => {
    const failures: HttpFailure[] = [];
    server = withSyntheticFailure((failure) => {
      failures.push(failure);
    });

    const response = await server.inject({
      method: 'GET',
      url: '/test/failure?sample=synthetic-query',
      headers: { authorization: 'Bearer synthetic-authorization' },
    });

    expect(response.statusCode).toBe(500);
    expect(response.headers['content-type']?.split(';')[0]).toBe('application/json');
    expect(response.body).toBe('{"error":"Internal Server Error"}');
    expect(failures).toEqual([{ kind: 'http_handler_failure' }]);
  });

  it.each(['throws', 'rejects'])(
    'keeps handling requests and closes when reporting %s',
    async (mode) => {
      const failures: HttpFailure[] = [];
      server = withSyntheticFailure((failure) => {
        failures.push(failure);
        const error = new Error('synthetic reporter failure');
        if (mode === 'throws') throw error;
        return Promise.reject(error);
      });

      const error = await server.inject('/test/failure');
      expect(error.statusCode).toBe(500);
      expect(error.body).toBe('{"error":"Internal Server Error"}');
      expect(failures).toEqual([{ kind: 'http_handler_failure' }]);
      expect((await server.inject('/health/live')).statusCode).toBe(200);
      await expect(server.close()).resolves.toBeUndefined();
    },
  );

  it('handles a synthetic handler failure with the reporter disabled', async () => {
    server = withSyntheticFailure();
    expect((await server.inject('/test/failure')).body).toBe('{"error":"Internal Server Error"}');
  });

  it('keeps a malformed client request in the 4xx range without capturing it', async () => {
    const failures: HttpFailure[] = [];
    server = createServer((failure) => {
      failures.push(failure);
    });
    server.post('/test/json', () => 'ok');
    const response = await server.inject({
      method: 'POST',
      url: '/test/json',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect(response.statusCode).toBe(400);
    expect(response.body).toBe('{"error":"Invalid Request"}');
    expect(failures).toEqual([]);
  });
});
