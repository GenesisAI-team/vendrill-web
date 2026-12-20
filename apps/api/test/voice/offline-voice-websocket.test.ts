import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceSession } from '../../src/application/voice/realtime-voice.js';
import { createServer } from '../../src/server.js';
import { deferred } from '../fixtures/deferred.js';

const route = '/voice/offline/v1';
const pcm = Uint8Array.of(0x10, 0x00, 0xf0, 0xff);
const ready = { type: 'ready' };
const complete = { type: 'turn-complete' };

let server: ReturnType<typeof createServer> | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await server?.close();
});

async function listen(instance = createServer()) {
  server = instance;
  return server.listen({ host: '127.0.0.1', port: 0 });
}

async function connect(address: string) {
  const socket = new WebSocket(address.replace(/^http:/, 'ws:') + route);
  socket.binaryType = 'arraybuffer';
  const received: unknown[] = [];
  socket.addEventListener('message', ({ data }) => {
    received.push(typeof data === 'string' ? JSON.parse(data) : new Uint8Array(data));
  });
  const closed = new Promise<CloseEvent>((resolve) =>
    socket.addEventListener('close', resolve, { once: true }),
  );
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => resolve(), { once: true });
    socket.addEventListener('error', () => reject(new Error('WebSocket handshake failed')), {
      once: true,
    });
  });
  return { socket, received, closed };
}

function submit(socket: WebSocket, chunk = pcm) {
  socket.send('start');
  socket.send(chunk);
  socket.send('end-turn');
}

function voiceSession(events: VoiceSession['events']): VoiceSession {
  return {
    events,
    startTurn: () => true,
    sendAudio: () => true,
    endTurn: () => true,
    close: vi.fn(),
  };
}

describe('offline voice WebSocket over loopback', () => {
  it('upgrades the versioned route and exchanges one turn of PCM before a normal close', async () => {
    const address = await listen();
    const client = await connect(address);
    submit(client.socket);

    expect(await client.closed).toMatchObject({ code: 1000, reason: 'completed' });
    expect(client.received).toEqual([ready, pcm, complete]);
    expect(await (await fetch(address + '/health/live')).json()).toEqual({ status: 'ok' });
    expect(await (await fetch(address + route)).json()).toEqual({ error: 'Not Found' });
  });

  it.each([
    ['end before start', ['end-turn'], [], 'invalid-sequence'],
    ['second start', ['start', 'start'], [ready], 'invalid-sequence'],
    ['end without PCM', ['start', 'end-turn'], [ready], 'invalid-sequence'],
    ['PCM before start', [pcm], [], 'invalid-sequence'],
    ['second PCM', ['start', pcm, pcm], [ready], 'invalid-sequence'],
    ['empty PCM', ['start', new Uint8Array()], [ready], 'invalid-message'],
    ['partial sample', ['start', Uint8Array.of(1)], [ready], 'invalid-message'],
    ['unsupported command', ['start '], [], 'invalid-message'],
    ['unexpected JSON', ['{"type":"start","extra":true}'], [], 'invalid-message'],
  ] as const)('rejects %s without opening a provider session', async (_, sent, prior, code) => {
    const provider = vi.fn();
    const client = await connect(await listen(createServer(undefined, provider)));
    for (const message of sent) client.socket.send(message);

    expect(await client.closed).toMatchObject({ code: 1008, reason: code });
    expect(client.received).toEqual([...prior, { type: 'error', code }]);
    expect(provider).not.toHaveBeenCalled();
  });

  it('rejects an oversized WebSocket message at the transport limit', async () => {
    const client = await connect(await listen());
    client.socket.send(new Uint8Array(4_097));

    expect(await client.closed).toMatchObject({ code: 1009 });
    expect(client.received).toEqual([]);
  });

  it('relays a provider interruption in order before turn completion', async () => {
    async function* events(): VoiceSession['events'] {
      yield { type: 'ready' };
      yield { type: 'audio', chunk: { bytes: pcm, sampleRateHz: 16_000 } };
      yield { type: 'interrupted' };
      yield { type: 'turn-complete' };
    }
    const session = voiceSession(events());
    const client = await connect(
      await listen(createServer(undefined, () => ({ openSession: () => session }))),
    );
    submit(client.socket);

    expect(await client.closed).toMatchObject({ code: 1000, reason: 'completed' });
    expect(client.received).toEqual([ready, pcm, { type: 'interrupted' }, complete]);
    expect(session.close).toHaveBeenCalledTimes(1);
  });

  it.each(['wire-close', 'close-command', 'server-close', 'extra-command'] as const)(
    'cancels the in-flight provider session on %s',
    async (operation) => {
      const reading = deferred<void>();
      const released = deferred<void>();
      async function* events(): VoiceSession['events'] {
        yield { type: 'ready' };
        reading.resolve();
        await released.promise;
        yield { type: 'turn-complete' };
      }
      const session = voiceSession(events());
      session.close = vi.fn(() => released.resolve());
      const instance = createServer(undefined, () => ({ openSession: () => session }));
      const client = await connect(await listen(instance));
      submit(client.socket);
      await reading.promise;
      await vi.waitFor(() => expect(client.received).toEqual([ready]));

      if (operation === 'wire-close') client.socket.close(1000);
      if (operation === 'close-command') client.socket.send('close');
      if (operation === 'server-close') await instance.close();
      if (operation === 'extra-command') client.socket.send('end-turn');

      const closed = await client.closed;
      await vi.waitFor(() => expect(session.close).toHaveBeenCalledTimes(1));
      if (operation === 'close-command') {
        expect(closed).toMatchObject({ code: 1000, reason: 'cancelled' });
      }
      if (operation === 'extra-command') {
        expect(closed).toMatchObject({ code: 1008, reason: 'invalid-sequence' });
        expect(client.received).toEqual([ready, { type: 'error', code: 'invalid-sequence' }]);
      } else {
        expect(client.received).toEqual([ready]);
      }
    },
  );

  it('expires a connection that starts without submitting a turn', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const createProvider = vi.fn();
    const client = await connect(await listen(createServer(undefined, createProvider)));
    client.socket.send('start');
    await vi.waitFor(() => expect(client.received).toEqual([ready]));
    await vi.advanceTimersByTimeAsync(15_000);

    expect(await client.closed).toMatchObject({ code: 1008, reason: 'timeout' });
    expect(client.received).toEqual([ready, { type: 'error', code: 'timeout' }]);
    expect(createProvider).not.toHaveBeenCalled();
  });

  it('sanitizes a provider error and closes the session', async () => {
    async function* events(): VoiceSession['events'] {
      yield { type: 'ready' };
      throw new Error('synthetic provider internals');
    }
    const session = voiceSession(events());
    const client = await connect(
      await listen(createServer(undefined, () => ({ openSession: () => session }))),
    );
    submit(client.socket);

    expect(await client.closed).toMatchObject({ code: 1011, reason: 'call-failed' });
    expect(client.received).toEqual([ready, { type: 'error', code: 'call-failed' }]);
    expect(session.close).toHaveBeenCalledTimes(1);
  });

  it('sanitizes a failure to construct the per-connection provider', async () => {
    const client = await connect(
      await listen(
        createServer(undefined, () => {
          throw new Error('synthetic composition failure');
        }),
      ),
    );
    submit(client.socket);

    expect(await client.closed).toMatchObject({ code: 1011, reason: 'call-failed' });
    expect(client.received).toEqual([ready, { type: 'error', code: 'call-failed' }]);
  });

  it.each([
    { bytes: pcm, sampleRateHz: 24_000 },
    { bytes: new Uint8Array(4_098), sampleRateHz: 16_000 },
  ])('does not expose output PCM outside the public format', async (chunk) => {
    async function* events(): VoiceSession['events'] {
      yield { type: 'ready' };
      yield { type: 'audio', chunk };
    }
    const session = voiceSession(events());
    const client = await connect(
      await listen(createServer(undefined, () => ({ openSession: () => session }))),
    );
    submit(client.socket);

    expect(await client.closed).toMatchObject({ code: 1011, reason: 'call-failed' });
    expect(client.received).toEqual([ready, { type: 'error', code: 'call-failed' }]);
    expect(session.close).toHaveBeenCalledTimes(1);
  });

  it('isolates overlapping connections on the same Fastify instance', async () => {
    const address = await listen();
    const [first, second] = await Promise.all([connect(address), connect(address)]);
    const otherPcm = new Uint8Array(4_096).fill(0x08);
    first.socket.send('start');
    submit(second.socket, otherPcm);
    expect(await second.closed).toMatchObject({ reason: 'completed' });
    first.socket.send(pcm);
    first.socket.send('end-turn');
    expect(await first.closed).toMatchObject({ reason: 'completed' });

    expect(first.received).toEqual([ready, pcm, complete]);
    expect(second.received).toEqual([ready, otherPcm, complete]);
  });
});
