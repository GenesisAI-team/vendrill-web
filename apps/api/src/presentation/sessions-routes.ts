import type { FastifyInstance } from 'fastify';
import type { CloseSessionInput, OfflineSessions } from '../application/offline-sessions.js';

const nonBlank = { type: 'string', pattern: '\\S' };
const timestamp = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const closeReasons = ['transport-local', 'transport-remote', 'transport-error', 'interrupted'];

function object(properties: Record<string, object>, required = Object.keys(properties)) {
  return { type: 'object', properties, required, additionalProperties: false };
}

const turn = object(
  {
    id: nonBlank,
    speaker: { type: 'string', enum: ['salesperson', 'customer'] },
    startMs: timestamp,
    endMs: timestamp,
    status: { type: 'string', enum: ['completed', 'interrupted', 'failed'] },
    text: { type: 'string' },
  },
  ['id', 'speaker', 'startMs', 'endMs', 'status'],
);
const closeBody = object({
  closeReason: { type: 'string', enum: closeReasons },
  steps: {
    type: 'array',
    items: object(
      {
        turn,
        action: object({
          type: {
            type: 'string',
            enum: [
              'present-value',
              'continue-pitch',
              'request-appointment',
              'record-appointment',
              'hang-up',
            ],
          },
        }),
      },
      ['turn'],
    ),
  },
});
const openSession = object({ id: nonBlank, status: { type: 'string', const: 'open' } });
const closedSession = object({
  id: nonBlank,
  status: { type: 'string', const: 'closed' },
  sector: { type: 'string' },
  closeReason: { type: 'string', enum: [...closeReasons, 'customer-refusal', 'customer-patience'] },
  outcome: {
    type: 'string',
    enum: ['none', 'appointment-agreed', 'appointment-recorded', 'refused'],
  },
  turns: { type: 'array', items: turn },
});
const sessionParams = object({ id: nonBlank });
const errorResponse = object({ error: { type: 'string' } });

export function registerSessionRoutes(server: FastifyInstance, sessions: OfflineSessions): void {
  server.post<{ Body: { greeting: string } }>(
    '/sessions',
    {
      schema: {
        body: object({ greeting: nonBlank }),
        response: { 201: openSession, 400: errorResponse },
      },
    },
    (request, reply) => {
      const session = sessions.start(request.body.greeting);
      return reply
        .code(201)
        .header('location', '/sessions/' + session.id)
        .send(session);
    },
  );

  server.get<{ Params: { id: string } }>(
    '/sessions/:id',
    {
      schema: {
        params: sessionParams,
        response: {
          200: { anyOf: [openSession, closedSession] },
          400: errorResponse,
          404: errorResponse,
        },
      },
    },
    (request, reply) => {
      const session = sessions.get(request.params.id);
      return session ?? reply.callNotFound();
    },
  );

  server.post<{ Params: { id: string }; Body: CloseSessionInput }>(
    '/sessions/:id/close',
    {
      schema: {
        params: sessionParams,
        body: closeBody,
        response: {
          200: closedSession,
          400: errorResponse,
          404: errorResponse,
          409: errorResponse,
        },
      },
    },
    (request, reply) => {
      const result = sessions.close(request.params.id, request.body);
      switch (result.status) {
        case 'closed':
          return result.session;
        case 'missing':
          return reply.callNotFound();
        case 'invalid':
          return reply.code(400).send({ error: 'Invalid Request' });
        case 'conflict':
          return reply.code(409).send({ error: 'Session Already Closed' });
      }
    },
  );
}
