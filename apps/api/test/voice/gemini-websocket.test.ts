import { once } from 'node:events';
import { Socket } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import { createConfiguredVoiceStream } from '../../src/infrastructure/voice/voice-configuration.js';
import { createGeminiWebSocketTransport } from '../../src/infrastructure/voice/gemini-websocket.js';
import { createServer } from '../../src/server.js';

const key = 'synthetic-key-for-loopback-only';
const active = { VOICE_STREAM_BACKEND: 'gemini-live', GEMINI_API_KEY: key };
const disposers: Array<() => Promise<void>> = [];

beforeEach(() => {
  const connect = Socket.prototype.connect;
  vi.spyOn(Socket.prototype, 'connect').mockImplementation(function (this: Socket, ...args) {
    const first: unknown = args[0];
    const options: unknown = Array.isArray(first) ? first[0] : first;
    if (
      options === null ||
      typeof options !== 'object' ||
      !('host' in options) ||
      options.host !== '127.0.0.1'
    ) {
      throw new Error('Tests accept only IPv4 loopback connections');
    }
    return Reflect.apply(connect, this, args);
  });
});

afterEach(async () => {
  try {
    for (const dispose of disposers.splice(0).reverse()) await dispose();
  } finally {
    vi.restoreAllMocks();
  }
});

function readFrames(socket: WebSocket) {
  const frames: Array<Buffer | string> = [];
  socket.on('message', (message, binary) => {
    if (!Buffer.isBuffer(message)) throw new TypeError('Expected Buffer in fixture');
    frames.push(binary ? message : message.toString());
  });
  return frames;
}

async function setupDouble() {
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  disposers.push(async () => {
    for (const socket of wss.clients) socket.terminate();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
  });
  await once(wss, 'listening');
  const bound = wss.address();
  if (!bound || typeof bound === 'string') throw new TypeError('Expected a loopback port');
  const connected = once(wss, 'connection');
  const endpoint = new URL(`ws://127.0.0.1:${bound.port}/live`);
  const connect = vi.fn((credential: string) =>
    createGeminiWebSocketTransport(credential, endpoint),
  );
  const remote = connected.then(([socket, request]) => {
    const peer = socket as WebSocket;
    return {
      peer,
      target: (request as { url: string }).url,
      frames: readFrames(peer),
      send: (frame: object) => peer.send(Buffer.from(JSON.stringify(frame))),
    };
  });
  return { connect, remote };
}

async function startClient(
  createProvider?: ReturnType<typeof createConfiguredVoiceStream>,
  route = '/voice/offline/v2',
) {
  const server = createServer(undefined, undefined, createProvider);
  const address = await server.listen({ host: '127.0.0.1', port: 0 });
  disposers.push(() => server.close());
  const client = new WebSocket(address.replace('http:', 'ws:') + route);
  disposers.push(async () => {
    if (client.readyState === WebSocket.CLOSED) return;
    const closed = once(client, 'close');
    client.terminate();
    await closed;
  });
  const frames = readFrames(client);
  await once(client, 'open');
  return { client, frames };
}

const ready = '{"type":"ready"}';
const turnComplete = '{"type":"turn-complete"}';
const interrupted = '{"type":"interrupted"}';
const failed = '{"type":"error","code":"call-failed"}';
const startInput = '{"realtimeInput":{"activityStart":{}}}';
const endInput = '{"realtimeInput":{"activityEnd":{}}}';
const audioInput = '{"realtimeInput":{"audio":{"data":"AQI=","mimeType":"audio/pcm;rate=16000"}}}';

function sendTurn(client: WebSocket) {
  client.send('start-turn');
  client.send(Buffer.from([1, 2]));
  client.send('end-turn');
}

function audioOutput(bytes: readonly number[]) {
  return {
    inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.from(bytes).toString('base64') },
  };
}

it('bounds transport writes before upgrade, after upgrade and after closing', async () => {
  const double = await setupDouble();
  const transport = double.connect(key);
  transport.listen(vi.fn());
  transport.send('setup');
  expect(() => transport.send('another setup')).toThrow('cannot accept a frame');
  const upstream = await double.remote;
  await vi.waitFor(() => expect(upstream.frames).toEqual(['setup']));
  expect(() => transport.send('x'.repeat(256 * 1024 + 1))).toThrow('cannot accept a frame');
  const closed = once(upstream.peer, 'close');
  transport.close();
  expect(() => transport.send('late')).toThrow('cannot accept a frame');
  await closed;
  expect(upstream.frames).toEqual(['setup']);
});

describe('opt-in Gemini Live at the WebSocket entry point', () => {
  it.each([undefined, 'simulated'])('keeps simulated mode %s even with a key', async (mode) => {
    const connect = vi.fn();
    const provider = createConfiguredVoiceStream(
      { VOICE_STREAM_BACKEND: mode, GEMINI_API_KEY: key },
      vi.fn(),
      connect,
    );
    const { client, frames } = await startClient(provider);
    client.send('start');
    await vi.waitFor(() => expect(frames).toEqual([ready]));
    sendTurn(client);
    await vi.waitFor(() => expect(frames).toEqual([ready, Buffer.from([1, 2]), turnComplete]));
    expect(connect).not.toHaveBeenCalled();
  });

  it.each([
    { VOICE_STREAM_BACKEND: 'qwen' },
    { VOICE_STREAM_BACKEND: 'gemini-live' },
    { VOICE_STREAM_BACKEND: 'gemini-live', GEMINI_API_KEY: '  ' },
    { VOICE_STREAM_BACKEND: 'gemini-live', GEMINI_API_KEY: 'key\r\nvalue' },
    { VOICE_STREAM_BACKEND: 'gemini-live', GEMINI_API_KEY: 'key\n' },
  ])('fails closed at startup for unsupported or incomplete configuration %#', (env) => {
    const connect = vi.fn();
    expect(() => createConfiguredVoiceStream(env, vi.fn(), connect)).toThrow(/voice/i);
    expect(connect).not.toHaveBeenCalled();
  });

  it('keeps v1 simulated during explicit opt-in', async () => {
    const connect = vi.fn();
    const provider = createConfiguredVoiceStream(active, vi.fn(), connect);
    const { client, frames } = await startClient(provider, '/voice/offline/v1');
    const closed = once(client, 'close');
    client.send('start');
    client.send(Buffer.from([1, 2]));
    client.send('end-turn');
    expect((await closed)[0]).toBe(1000);
    expect(frames).toEqual([ready, Buffer.from([1, 2]), turnComplete]);
    expect(connect).not.toHaveBeenCalled();
  });

  it('waits for setup, streams two turns, separates usage and drops interrupted output', async () => {
    const double = await setupDouble();
    const report = vi.fn();
    const provider = createConfiguredVoiceStream(active, report, double.connect);
    const { client, frames } = await startClient(provider);
    expect(double.connect).not.toHaveBeenCalled();
    client.send('start');
    const upstream = await double.remote;
    await vi.waitFor(() => expect(upstream.frames).toHaveLength(1));
    expect(upstream.target).toBe(`/live?key=${key}`);
    expect(JSON.parse(String(upstream.frames[0]))).toEqual({
      setup: {
        model: 'models/gemini-4-live',
        generationConfig: { responseModalities: ['AUDIO'] },
        realtimeInputConfig: {
          automaticActivityDetection: { disabled: true },
          activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
        },
      },
    });
    expect(frames).toEqual([]);
    upstream.send({ setupComplete: {} });
    await vi.waitFor(() => expect(frames).toEqual([ready]));
    sendTurn(client);
    await vi.waitFor(() =>
      expect(upstream.frames.slice(1)).toEqual([startInput, audioInput, endInput]),
    );
    upstream.send({
      serverContent: { modelTurn: { parts: [audioOutput([10, 0, 40, 0, 70, 0])] } },
      usageMetadata: {
        promptTokenCount: 7,
        responseTokenCount: 3,
        totalTokenCount: 10,
        extra: key,
      },
    });
    const firstAudio = Buffer.from([20, 0, 60, 0]);
    await vi.waitFor(() => expect(frames).toEqual([ready, firstAudio]));
    expect(report.mock.calls).toEqual([
      [{ promptTokenCount: 7, responseTokenCount: 3, totalTokenCount: 10 }],
    ]);
    upstream.send({
      serverContent: { interrupted: true, modelTurn: { parts: [audioOutput([2, 0, 4, 0, 6, 0])] } },
    });
    upstream.send({
      serverContent: {
        modelTurn: { parts: [audioOutput([2, 0, 4, 0, 6, 0])] },
        turnComplete: true,
      },
    });
    await vi.waitFor(() => expect(frames).toEqual([ready, firstAudio, interrupted, turnComplete]));

    sendTurn(client);
    await vi.waitFor(() =>
      expect(upstream.frames.slice(4)).toEqual([startInput, audioInput, endInput]),
    );
    upstream.send({
      serverContent: {
        modelTurn: { parts: [audioOutput([90, 0]), audioOutput([60, 0, 30, 0])] },
        turnComplete: true,
      },
    });
    await vi.waitFor(() =>
      expect(frames.slice(4)).toEqual([Buffer.from([80, 0, 40, 0]), turnComplete]),
    );
    expect(double.connect).toHaveBeenCalledExactlyOnceWith(key);
    const upstreamClosed = once(upstream.peer, 'close');
    const clientClosed = once(client, 'close');
    client.send('close');
    expect((await clientClosed)[0]).toBe(1000);
    expect((await upstreamClosed)[0]).toBe(1000);
  });

  it('completes silent turns without asking the provider to generate', async () => {
    const double = await setupDouble();
    const provider = createConfiguredVoiceStream(active, vi.fn(), double.connect);
    const { client, frames } = await startClient(provider);
    client.send('start');
    const upstream = await double.remote;
    await vi.waitFor(() => expect(upstream.frames).toHaveLength(1));
    upstream.send({ setupComplete: {} });
    await vi.waitFor(() => expect(frames).toEqual([ready]));
    client.send('start-turn');
    client.send('end-turn');
    await vi.waitFor(() => expect(frames).toEqual([ready, turnComplete]));
    sendTurn(client);
    await vi.waitFor(() =>
      expect(upstream.frames.slice(1)).toEqual([startInput, audioInput, endInput]),
    );
  });

  it('closes the upstream when the client disconnects during setup', async () => {
    const double = await setupDouble();
    const provider = createConfiguredVoiceStream(active, vi.fn(), double.connect);
    const { client, frames } = await startClient(provider);
    client.send('start');
    const upstream = await double.remote;
    await vi.waitFor(() => expect(upstream.frames).toHaveLength(1));
    const closed = once(upstream.peer, 'close');
    client.terminate();
    expect((await closed)[0]).toBe(1000);
    expect(frames).toEqual([]);
  });

  it.each(['invalid-json', 'error-frame', 'remote-close', 'go-away', 'oversized'] as const)(
    'normalizes %s to the existing public error and releases the upstream',
    async (failure) => {
      const double = await setupDouble();
      const provider = createConfiguredVoiceStream(active, vi.fn(), double.connect);
      const { client, frames } = await startClient(provider);
      client.send('start');
      const upstream = await double.remote;
      await vi.waitFor(() => expect(upstream.frames).toHaveLength(1));
      const upstreamClosed = once(upstream.peer, 'close');
      const clientClosed = once(client, 'close');
      if (failure === 'invalid-json') upstream.peer.send('{');
      if (failure === 'error-frame') upstream.send({ error: { message: key } });
      if (failure === 'go-away') upstream.send({ goAway: { timeLeft: '2s' } });
      if (failure === 'remote-close') upstream.peer.close(1011, key);
      if (failure === 'oversized') upstream.peer.send(Buffer.alloc(256 * 1024 + 1));
      expect((await clientClosed)[0]).toBe(1011);
      expect(frames).toEqual([failed]);
      await upstreamClosed;
    },
  );
});
