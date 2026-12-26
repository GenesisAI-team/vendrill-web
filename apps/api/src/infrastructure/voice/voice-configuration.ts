import { createGeminiLiveProvider, type GeminiTransport } from './gemini-live.js';
import type { GeminiUsage } from './gemini-live-protocol.js';
import { createOfflinePcmOutput } from './gemini-live-pcm.js';
import { createGeminiWebSocketTransport } from './gemini-websocket.js';

export function createConfiguredVoiceStream(
  env: NodeJS.ProcessEnv,
  reportUsage: (usage: GeminiUsage) => void,
  connect: (key: string) => GeminiTransport = createGeminiWebSocketTransport,
) {
  const mode = env.VOICE_STREAM_BACKEND;
  if (mode === undefined || mode === 'simulated') return undefined;
  if (mode !== 'gemini-live') throw new Error('Unsupported voice stream backend');

  const key = env.GEMINI_API_KEY;
  if (!key || /[^!-~]/.test(key)) throw new Error('Invalid Gemini voice configuration');

  return () =>
    createGeminiLiveProvider(() => connect(key), {
      setupTimeoutMs: 5_000,
      completeSilentTurns: true,
      createOutput: createOfflinePcmOutput,
      reportUsage,
    });
}
