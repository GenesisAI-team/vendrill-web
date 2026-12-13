import Fastify from 'fastify';

export type HttpFailure = Readonly<{ kind: 'http_handler_failure' }>;
export type ReportFailure = (failure: HttpFailure) => void | Promise<void>;

export function createServer(report?: ReportFailure) {
  const server = Fastify({ exposeHeadRoutes: false, forceCloseConnections: 'idle' });

  server.get(
    '/health/live',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            properties: { status: { const: 'ok' } },
            required: ['status'],
            additionalProperties: false,
          },
        },
      },
    },
    async () => ({ status: 'ok' }),
  );

  server.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'Not Found' }));

  server.setErrorHandler((error, _request, reply) => {
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return reply.code(status).send({ error: 'Invalid Request' });
    }

    reply.code(500).send({ error: 'Internal Server Error' });
    if (report) {
      setImmediate(() => {
        void Promise.resolve()
          .then(() => report({ kind: 'http_handler_failure' }))
          .catch(() => {
            // Best-effort reporting must not affect the response or shutdown.
          });
      });
    }
  });

  return server;
}
