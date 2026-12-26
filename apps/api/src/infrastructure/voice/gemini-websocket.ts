import WebSocket from 'ws';
import type { GeminiTransport, GeminiTransportEvent } from './gemini-live.js';

const endpoint = new URL(
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent',
);
const maxFrameBytes = 256 * 1024;
const maxBufferedBytes = 256 * 1024;

export function createGeminiWebSocketTransport(
  key: string,
  target: URL = endpoint,
): GeminiTransport {
  const url = new URL(target);
  url.searchParams.set('key', key);
  // ws supports closeTimeout, which the pinned @types/ws does not declare yet.
  const options = {
    followRedirects: false,
    perMessageDeflate: false,
    rejectUnauthorized: true,
    maxPayload: maxFrameBytes,
    closeTimeout: 1_000,
  };
  const socket = new WebSocket(url, options);
  let setup: string | undefined;
  let receive: (event: GeminiTransportEvent) => void;

  function write(text: string) {
    socket.send(text, (error) => {
      if (error) receive({ type: 'error' });
    });
  }

  return {
    listen(listener) {
      receive = listener;

      socket.once('open', () => {
        if (setup === undefined) return;
        const frame = setup;
        setup = undefined;
        write(frame);
      });
      socket.on('message', (message) => {
        if (!Buffer.isBuffer(message)) {
          receive({ type: 'error' });
          return;
        }
        receive({ type: 'message', text: message.toString('utf8') });
      });
      socket.on('error', () => receive({ type: 'error' }));
      socket.once('close', (code) => {
        setup = undefined;
        receive({ type: code === 1000 ? 'close' : 'error' });
      });
    },
    send(text) {
      if (socket.readyState === WebSocket.CONNECTING && setup === undefined) {
        setup = text;
        return;
      }
      if (
        socket.readyState !== WebSocket.OPEN ||
        socket.bufferedAmount + Buffer.byteLength(text) > maxBufferedBytes
      ) {
        throw new Error('Gemini WebSocket cannot accept a frame');
      }
      write(text);
    },
    close() {
      setup = undefined;
      socket.close(1000);
    },
  };
}
