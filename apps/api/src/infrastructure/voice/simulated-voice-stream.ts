import { maxTurnBytes, maxTurnChunks } from '../../application/voice/offline-voice-stream.js';
import type {
  Pcm16Chunk,
  RealtimeVoiceProvider,
  VoiceSession,
} from '../../application/voice/realtime-voice.js';

function openSession(): VoiceSession {
  let phase: 'idle' | 'input' | 'submitted' | 'closed' = 'idle';
  let chunks: Pcm16Chunk[] = [];
  let bytes = 0;
  let wake: (() => void) | undefined;

  function isClosed() {
    return phase === 'closed';
  }

  async function* events(): VoiceSession['events'] {
    if (isClosed()) return;
    yield { type: 'ready' };
    while (!isClosed()) {
      if (phase !== 'submitted') {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        wake = undefined;
        continue;
      }
      for (const chunk of chunks) {
        if (isClosed()) return;
        yield { type: 'audio', chunk };
      }
      if (isClosed()) return;
      chunks = [];
      bytes = 0;
      phase = 'idle';
      yield { type: 'turn-complete' };
    }
  }

  return {
    events: events(),
    startTurn() {
      if (phase !== 'idle') return false;
      phase = 'input';
      return true;
    },
    sendAudio(chunk) {
      const length = chunk.bytes.length;
      if (phase !== 'input' || chunks.length >= maxTurnChunks || bytes + length > maxTurnBytes) {
        return false;
      }
      if (length === 0 || length % 2 !== 0 || chunk.sampleRateHz !== 16_000) return false;
      chunks.push({ bytes: Uint8Array.from(chunk.bytes), sampleRateHz: chunk.sampleRateHz });
      bytes += length;
      return true;
    },
    endTurn() {
      if (phase !== 'input') return false;
      phase = 'submitted';
      wake?.();
      return true;
    },
    close() {
      phase = 'closed';
      chunks = [];
      wake?.();
    },
  };
}

export function createSimulatedVoiceStreamProvider(): RealtimeVoiceProvider {
  return { openSession };
}
