import { setImmediate as reportingTurn } from 'node:timers/promises';
import { InMemoryCallHistoryRepository } from '@vendrill/conversation';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer, type HttpFailure, type ReportFailure } from '../src/server.js';

const greeting = 'Buenos días, clínica veterinaria.';
const transportClose = { closeReason: 'transport-local', steps: [] };

function step(id: string, startMs: number, type: string) {
  return {
    turn: {
      id,
      speaker: 'salesperson',
      startMs,
      endMs: startMs + 5,
      status: 'completed',
      text: 'Texto sintético.',
    },
    action: { type },
  };
}

describe('offline session HTTP contract', () => {
  const servers: ReturnType<typeof createServer>[] = [];

  function setup(report?: ReportFailure) {
    const server = createServer(report);
    servers.push(server);
    return server;
  }

  afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
    vi.restoreAllMocks();
  });

  async function start(server: ReturnType<typeof createServer>, text = greeting) {
    const response = await server.inject({
      method: 'POST',
      url: '/sessions',
      payload: { greeting: text },
    });
    const { id } = response.json<{ id: string }>();
    expect(response.statusCode).toBe(201);
    expect(response.headers['content-type']).toMatch(/^application\/json/);
    expect(typeof id).toBe('string');
    expect(id).not.toBe('');
    expect(response.json()).toEqual({ id, status: 'open' });
    expect(response.headers.location).toBe('/sessions/' + id);
    return '/sessions/' + id;
  }

  it('starts, reads, closes and retrieves the recorded appointment and ordered turns', async () => {
    const server = setup();
    const url = await start(server);
    const id = url.split('/').at(-1);
    const opened = await server.inject(url);
    expect(opened.statusCode).toBe(200);
    expect(opened.json()).toEqual({ id, status: 'open' });

    const value = step('value', 10, 'present-value');
    const request = step('request', 0, 'request-appointment');
    const booking = step('booking', 15, 'record-appointment');
    const closed = await server.inject({
      method: 'POST',
      url: url + '/close',
      payload: { ...transportClose, steps: [value, request, booking, booking] },
    });

    expect(closed.statusCode).toBe(200);
    expect(closed.json()).toEqual({
      id,
      status: 'closed',
      sector: 'veterinarias',
      closeReason: 'transport-local',
      outcome: 'appointment-recorded',
      turns: [request.turn, value.turn, booking.turn],
    });
    const recorded = await server.inject(url);
    expect(recorded.statusCode).toBe(200);
    expect(recorded.body).toBe(closed.body);
  });

  it('records a definitive refusal and the domain close reason', async () => {
    const server = setup();
    const url = await start(server, 'Hola.');
    const refused = await server.inject({
      method: 'POST',
      url: url + '/close',
      payload: {
        ...transportClose,
        steps: [
          step('request', 0, 'request-appointment'),
          step('booking', 5, 'record-appointment'),
          step('end', 10, 'hang-up'),
        ],
      },
    });
    expect(refused.statusCode).toBe(200);
    expect(refused.json()).toMatchObject({
      status: 'closed',
      sector: 'generico',
      closeReason: 'customer-refusal',
      outcome: 'refused',
    });
  });

  it('returns the original response for identical concurrent and later closes and rejects a different request', async () => {
    const server = setup();
    const url = await start(server);
    const save = vi.spyOn(InMemoryCallHistoryRepository.prototype, 'save');
    const closeUrl = url + '/close';
    const value = step('value', 0, 'present-value');
    const input = { ...transportClose, steps: [value] };
    const equivalent = {
      steps: [{ action: value.action, turn: { ...value.turn, id: value.turn.id } }],
      closeReason: 'transport-local',
    };
    const [first, second] = await Promise.all([
      server.inject({ method: 'POST', url: closeUrl, payload: input }),
      server.inject({ method: 'POST', url: closeUrl, payload: equivalent }),
    ]);
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(second.body).toBe(first.body);
    expect(first.json().turns).toEqual([value.turn]);

    const conflict = await server.inject({
      method: 'POST',
      url: closeUrl,
      payload: { ...input, steps: [step('value', 0, 'continue-pitch')] },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: 'Session Already Closed' });
    expect((await server.inject({ method: 'POST', url: closeUrl, payload: input })).body).toBe(
      first.body,
    );
    expect((await server.inject(url)).body).toBe(first.body);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('distinguishes unknown IDs and keeps sessions independent across IDs and server instances', async () => {
    const server = setup();
    const other = setup();
    const first = await start(server);
    const second = await start(server);
    const third = await start(other);
    expect(new Set([first, second, third]).size).toBe(3);

    for (const [instance, url] of [
      [server, third],
      [other, first],
    ] as const) {
      const unknown = await instance.inject(url);
      const unknownClose = await instance.inject({
        method: 'POST',
        url: url + '/close',
        payload: transportClose,
      });
      for (const response of [unknown, unknownClose]) {
        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual({ error: 'Not Found' });
      }
    }
    expect(
      (await server.inject({ method: 'POST', url: first + '/close', payload: transportClose }))
        .statusCode,
    ).toBe(200);
    expect((await server.inject(second)).json().status).toBe('open');
    expect((await other.inject(third)).json().status).toBe('open');
  });

  it('sanitizes schema and simulation validation failures, leaves the session open and accepts a corrected close', async () => {
    const failures: HttpFailure[] = [];
    const server = setup((failure) => {
      failures.push(failure);
    });
    for (const payload of [{}, { greeting: '   ' }, { greeting: 123 }, { greeting, extra: true }]) {
      const rejected = await server.inject({ method: 'POST', url: '/sessions', payload });
      expect(rejected.statusCode).toBe(400);
      expect(rejected.json()).toEqual({ error: 'Invalid Request' });
    }
    const url = await start(server);
    const value = step('synthetic-sensitive', 10, 'present-value');
    for (const payload of [
      { closeReason: 'customer-refusal', steps: [] },
      { ...transportClose, steps: [step('synthetic-sensitive', 10, 'unsupported-action')] },
      { ...transportClose, steps: [{ ...value, turn: { ...value.turn, startMs: '10' } }] },
      { ...transportClose, steps: [{ ...value, turn: { ...value.turn, endMs: 0 } }] },
      { ...transportClose, steps: [value, { ...value, action: { type: 'continue-pitch' } }] },
    ]) {
      const rejected = await server.inject({ method: 'POST', url: url + '/close', payload });
      expect(rejected.statusCode).toBe(400);
      expect(rejected.json()).toEqual({ error: 'Invalid Request' });
      expect((await server.inject(url)).json().status).toBe('open');
    }
    const corrected = await server.inject({
      method: 'POST',
      url: url + '/close',
      payload: { ...transportClose, steps: [value] },
    });
    expect(corrected.statusCode).toBe(200);
    expect(corrected.json().turns).toEqual([value.turn]);
    await reportingTurn();
    expect(failures).toEqual([]);
    expect((await server.inject('/health/live')).json()).toEqual({ status: 'ok' });
  });
  it('reports a failed history write once without leaking its contents and allows a retry', async () => {
    const failures: HttpFailure[] = [];
    const server = setup((failure) => {
      failures.push(failure);
    });
    const url = await start(server);
    const save = vi
      .spyOn(InMemoryCallHistoryRepository.prototype, 'save')
      .mockImplementationOnce(() => {
        throw new Error('Detalle sintético privado.');
      });
    const turn = {
      id: 'transcript',
      speaker: 'customer',
      startMs: 0,
      endMs: 5,
      status: 'interrupted',
    };
    const request = {
      method: 'POST',
      url: url + '/close',
      payload: { ...transportClose, steps: [{ turn }] },
    } as const;

    const failed = await server.inject(request);
    expect(failed.statusCode).toBe(500);
    expect(failed.json()).toEqual({ error: 'Internal Server Error' });
    await reportingTurn();
    expect(failures).toEqual([{ kind: 'http_handler_failure' }]);
    expect((await server.inject(url)).json().status).toBe('open');

    const retried = await server.inject(request);
    expect(retried.statusCode).toBe(200);
    expect(retried.json().turns).toEqual([turn]);
    expect(save).toHaveBeenCalledTimes(2);
    expect((await server.inject('/health/live')).json()).toEqual({ status: 'ok' });
  });
});
