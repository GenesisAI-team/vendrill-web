import type { Pcm16Chunk } from '../../application/voice/realtime-voice.js';

export const setupFrame = {
  setup: {
    model: 'models/gemini-4-live',
    generationConfig: { responseModalities: ['AUDIO'] },
    realtimeInputConfig: {
      automaticActivityDetection: { disabled: true },
      activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
    },
  },
};

const usageFields = [
  'promptTokenCount',
  'responseTokenCount',
  'thoughtsTokenCount',
  'cachedContentTokenCount',
  'totalTokenCount',
] as const;

export type GeminiUsage = Readonly<Partial<Record<(typeof usageFields)[number], number>>>;

interface ServerFrame {
  readonly ready: boolean;
  readonly goAway: boolean;
  readonly usage?: GeminiUsage;
  readonly interrupted: boolean;
  readonly turnComplete: boolean;
  readonly audio: readonly Pcm16Chunk[];
}

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Expected a Live API object');
  }
  return value as Record<string, unknown>;
}

function flag(value: unknown): boolean {
  if (value !== undefined && typeof value !== 'boolean') {
    throw new TypeError('Expected a Live API boolean');
  }
  return value === true;
}

function pcmParts(modelTurn: unknown): Pcm16Chunk[] {
  const { parts } = object(modelTurn);
  if (!Array.isArray(parts)) throw new TypeError('Expected Live API turn parts');

  const audio = [];
  for (const part of parts) {
    const { inlineData } = object(part);
    if (inlineData === undefined) continue;

    const { data, mimeType } = object(inlineData);
    if (typeof mimeType !== 'string') throw new TypeError('Expected an inline media type');
    if (mimeType !== 'audio/pcm' && mimeType !== 'audio/pcm;rate=24000') continue;
    if (typeof data !== 'string') throw new TypeError('Expected base64 audio');

    const bytes = Buffer.from(data, 'base64');
    if (bytes.length === 0 || bytes.length % 2 !== 0 || bytes.toString('base64') !== data) {
      throw new TypeError('Expected complete PCM samples encoded as base64');
    }
    audio.push({ bytes: Uint8Array.from(bytes), sampleRateHz: 24000 });
  }
  return audio;
}

function parseUsage(value: unknown): GeminiUsage | undefined {
  if (value === undefined) return undefined;
  const metadata = object(value);
  const usage: Partial<Record<(typeof usageFields)[number], number>> = {};
  for (const field of usageFields) {
    const count = metadata[field];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0)
      usage[field] = count;
  }
  return Object.keys(usage).length ? usage : undefined;
}

export function parseServerFrame(text: string): ServerFrame {
  const { setupComplete, serverContent, usageMetadata, goAway, error } = object(
    JSON.parse(text) as unknown,
  );
  if (error !== undefined) throw new TypeError('Live API rejected the request');
  if (setupComplete !== undefined) object(setupComplete);

  const content = serverContent === undefined ? {} : object(serverContent);
  const interrupted = flag(content.interrupted);
  return {
    ready: setupComplete !== undefined,
    goAway: goAway !== undefined,
    usage: parseUsage(usageMetadata),
    interrupted,
    turnComplete: flag(content.turnComplete),
    audio: interrupted || content.modelTurn === undefined ? [] : pcmParts(content.modelTurn),
  };
}
