import { randomUUID } from 'node:crypto';
import { createOfflineSimulation, InMemoryCallHistoryRepository } from '@vendrill/conversation';
import Fastify from 'fastify';
import { createOfflineSessions } from './application/offline-sessions.js';
import type { RealtimeVoiceProvider } from './application/voice/realtime-voice.js';
import { createSimulatedVoiceStreamProvider } from './infrastructure/voice/simulated-voice-stream.js';
import { createSimulatedVoiceProvider } from './infrastructure/voice/simulated-voice.js';
import { registerOfflineVoiceWebSocket } from './presentation/offline-voice-websocket.js';
import { registerSessionRoutes } from './presentation/sessions-routes.js';

export type HttpFailure = Readonly<{ kind: 'http_handler_failure' }>;
export type ReportFailure = (failure: HttpFailure) => void | Promise<void>;

export function createServer(
  report?: ReportFailure,
  createVoiceProvider?: () => RealtimeVoiceProvider,
  createStreamProvider = createVoiceProvider ?? createSimulatedVoiceStreamProvider,
) {
  const server = Fastify({
    exposeHeadRoutes: false,
    forceCloseConnections: 'idle',
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  registerOfflineVoiceWebSocket(
    server,
    createVoiceProvider ?? createSimulatedVoiceProvider,
    createStreamProvider,
  );
  const simulation = createOfflineSimulation(new InMemoryCallHistoryRepository());
  registerSessionRoutes(server, createOfflineSessions(simulation, randomUUID));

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
