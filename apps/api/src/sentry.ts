import { randomUUID } from 'node:crypto';
import https from 'node:https';
import { createTransport, NodeClient } from '@sentry/node';
import { createServer } from './server.js';

const sentryDsn =
  /^https:\/\/[a-f0-9]{32}@o[0-9]+\.ingest(?:\.(?:us|de))?\.sentry\.io\/[1-9][0-9]*$/;
const requestTimeoutMs = 1_000;
const maxFlushMs = 100;

type SentryOptions = ConstructorParameters<typeof NodeClient>[0];
type TransportFactory = (
  options: Parameters<SentryOptions['transport']>[0],
  signal: AbortSignal,
) => ReturnType<SentryOptions['transport']>;

const createHttpsTransport: TransportFactory = (options, shutdown) =>
  createTransport(
    { ...options, bufferSize: 8 },
    ({ body }) =>
      new Promise((resolve, reject) => {
        const fail = () => reject(new Error('Sentry transport failed'));
        const request = https.request(
          options.url,
          {
            method: 'POST',
            agent: false,
            rejectUnauthorized: true,
            signal: AbortSignal.any([shutdown, AbortSignal.timeout(requestTimeoutMs)]),
            headers: { 'content-type': 'application/x-sentry-envelope' },
          },
          (response) => {
            response.on('error', fail);
            response.on('end', () =>
              resolve({
                statusCode: response.statusCode,
                headers: {
                  'retry-after': response.headersDistinct['retry-after']?.[0] ?? null,
                  'x-sentry-rate-limits':
                    response.headersDistinct['x-sentry-rate-limits']?.[0] ?? null,
                },
              }),
            );
            response.resume();
          },
        );
        request.on('error', fail);
        request.end(body);
      }),
  );

export function createObservedServer(
  dsn: string,
  shutdownTimeoutMs: number,
  transport = createHttpsTransport,
  createStreamProvider?: Parameters<typeof createServer>[2],
) {
  // Compare the entire input before giving the SDK any URL to parse.
  if (sentryDsn.exec(dsn)?.[0] !== dsn) throw new Error('Invalid SENTRY_DSN configuration');

  const shutdown = new AbortController();
  const client = new NodeClient({
    dsn,
    integrations: [],
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    includeServerName: false,
    attachStacktrace: false,
    stackParser: () => [],
    sendClientReports: false,
    debug: false,
    transport: (options) => transport(options, shutdown.signal),
  });

  const reportFailure = () => {
    // Send a fully prepared event so the SDK never merges ambient scope or request data.
    client.sendEvent({
      event_id: randomUUID().replaceAll('-', ''),
      message: 'http_handler_failure',
    });
  };
  const server = createServer(reportFailure, undefined, createStreamProvider);

  let flushDeadline = 0;
  server.addHook('preClose', async () => {
    flushDeadline = performance.now() + Math.min(maxFlushMs, Math.floor(shutdownTimeoutMs / 2));
  });
  server.addHook('onClose', async () => {
    const remaining = Math.floor(flushDeadline - performance.now());
    // Zero would request an unbounded SDK flush. If HTTP used the budget, abort immediately.
    const closing = Promise.resolve(client.close(Math.max(1, remaining))).catch(() => false);
    if (remaining > 0) await closing;
    shutdown.abort();
  });

  return server;
}
