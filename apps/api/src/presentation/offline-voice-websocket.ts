import websocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { runOfflineVoiceCall } from '../application/voice/offline-voice-call.js';
import {
  createOfflineVoiceStream,
  type OfflineVoiceStreamEvent,
} from '../application/voice/offline-voice-stream.js';
import type { Pcm16Chunk, RealtimeVoiceProvider } from '../application/voice/realtime-voice.js';

const maxMessageBytes = 4_096;
const sampleRateHz = 16_000;
const sessionTimeoutMs = 15_000;

type CreateProvider = () => RealtimeVoiceProvider;
type ProtocolError = 'invalid-message' | 'invalid-sequence' | 'timeout' | 'call-failed';
type ConnectionState =
  | { phase: 'awaiting-start' | 'awaiting-pcm' | 'running' | 'closed' }
  | { phase: 'awaiting-end'; pcm: Pcm16Chunk };

export function registerOfflineVoiceWebSocket(
  server: FastifyInstance,
  createProvider: CreateProvider,
  createStreamProvider: CreateProvider,
) {
  // ws supports closeTimeout, which the pinned @types/ws does not declare yet.
  const options = { maxPayload: maxMessageBytes, perMessageDeflate: false, closeTimeout: 1_000 };
  server.register(websocket, {
    options,
    errorHandler(_error, socket) {
      if (socket.readyState === socket.OPEN) socket.terminate();
    },
    preClose(done) {
      for (const socket of this.websocketServer.clients) socket.terminate();
      this.websocketServer.close(done);
    },
  });
  server.register(async (routes) => {
    routes.route({
      method: 'GET',
      url: '/voice/offline/v1',
      handler: (_request, reply) => reply.callNotFound(),
      wsHandler: (socket) => handleConnection(socket, createProvider),
    });
    routes.route({
      method: 'GET',
      url: '/voice/offline/v2',
      handler: (_request, reply) => reply.callNotFound(),
      wsHandler: (socket) => handleStream(socket, createStreamProvider),
    });
  });
}

function isPcm(bytes: Uint8Array) {
  return bytes.length > 0 && bytes.length <= maxMessageBytes && bytes.length % 2 === 0;
}

function sendEvent(socket: WebSocket, event: OfflineVoiceStreamEvent): Promise<void> {
  let payload: Uint8Array | string;
  if (event.type === 'audio') {
    const { bytes, sampleRateHz: rate } = event.chunk;
    if (rate !== sampleRateHz || !isPcm(bytes)) throw new RangeError('Unexpected output PCM');
    payload = bytes;
  } else {
    payload = JSON.stringify({ type: event.type });
  }
  return new Promise((resolve, reject) => {
    socket.send(payload, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function handleConnection(socket: WebSocket, createProvider: CreateProvider) {
  let state: ConnectionState = { phase: 'awaiting-start' };
  const controller = new AbortController();
  const deadline = setTimeout(() => fail('timeout'), sessionTimeoutMs);

  function cancel() {
    clearTimeout(deadline);
    state = { phase: 'closed' };
    controller.abort();
  }

  function fail(error: ProtocolError) {
    cancel();
    if (socket.readyState !== socket.OPEN) return;
    socket.send(JSON.stringify({ type: 'error', code: error }));
    socket.close(error === 'call-failed' ? 1011 : 1008, error);
  }

  async function run(chunk: Pcm16Chunk) {
    try {
      const result = await runOfflineVoiceCall(createProvider(), {
        pcm: chunk,
        onEvent: (event) => sendEvent(socket, event),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (result === 'completed') {
        cancel();
        socket.close(1000, 'completed');
      } else {
        fail('call-failed');
      }
    } catch {
      fail('call-failed');
    }
  }

  socket.on('close', cancel);
  socket.on('error', cancel);
  socket.on('message', (message, binary) => {
    if (state.phase === 'closed') return;
    if (!Buffer.isBuffer(message)) return fail('invalid-message');

    if (binary) {
      if (!isPcm(message)) return fail('invalid-message');
      if (state.phase !== 'awaiting-pcm') return fail('invalid-sequence');
      state = { phase: 'awaiting-end', pcm: { bytes: message, sampleRateHz } };
      return;
    }

    switch (message.toString()) {
      case 'start':
        if (state.phase !== 'awaiting-start') return fail('invalid-sequence');
        state = { phase: 'awaiting-pcm' };
        socket.send(JSON.stringify({ type: 'ready' }));
        return;
      case 'end-turn': {
        if (state.phase !== 'awaiting-end') return fail('invalid-sequence');
        const { pcm } = state;
        state = { phase: 'running' };
        void run(pcm);
        return;
      }
      case 'close':
        cancel();
        socket.close(1000, 'cancelled');
        return;
      default:
        fail('invalid-message');
    }
  });
}

function handleStream(socket: WebSocket, createProvider: CreateProvider) {
  let stream: ReturnType<typeof createOfflineVoiceStream> | undefined;
  let closed = false;
  const deadline = setTimeout(() => finish('timeout'), sessionTimeoutMs);

  function dispose() {
    closed = true;
    clearTimeout(deadline);
    const active = stream;
    stream = undefined;
    active?.close();
  }

  function finish(reason: ProtocolError | 'cancelled') {
    if (closed) return;
    try {
      dispose();
    } catch {
      reason = 'call-failed';
    }
    if (socket.readyState !== socket.OPEN) return;
    if (reason === 'cancelled') {
      socket.close(1000, reason);
      return;
    }
    socket.send(JSON.stringify({ type: 'error', code: reason }));
    socket.close(reason === 'call-failed' ? 1011 : 1008, reason);
  }

  socket.on('close', () => finish('cancelled'));
  socket.on('error', () => finish('call-failed'));
  socket.on('message', (message, binary) => {
    if (closed) return;
    if (!Buffer.isBuffer(message)) return finish('invalid-message');
    try {
      if (binary) {
        if (!isPcm(message)) return finish('invalid-message');
        if (!stream?.sendAudio({ bytes: message, sampleRateHz })) finish('invalid-sequence');
        return;
      }

      switch (message.toString()) {
        case 'start':
          if (stream) return finish('invalid-sequence');
          stream = createOfflineVoiceStream(createProvider().openSession(), (event) =>
            sendEvent(socket, event),
          );
          void stream.run().catch(() => finish('call-failed'));
          return;
        case 'start-turn':
          if (!stream?.startTurn()) finish('invalid-sequence');
          return;
        case 'end-turn':
          if (!stream?.endTurn()) finish('invalid-sequence');
          return;
        case 'interrupt':
          if (!stream) return finish('invalid-sequence');
          void stream
            .interrupt()
            .then((accepted) => {
              if (!accepted) finish('invalid-sequence');
            })
            .catch(() => finish('call-failed'));
          return;
        case 'close':
          finish('cancelled');
          return;
        default:
          finish('invalid-message');
      }
    } catch {
      finish('call-failed');
    }
  });
}
