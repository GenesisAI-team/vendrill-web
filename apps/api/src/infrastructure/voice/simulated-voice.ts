import type {
  Pcm16Chunk,
  RealtimeVoiceProvider,
  VoiceSession,
} from '../../application/voice/realtime-voice.js';

type SessionState =
  | { phase: 'idle' | 'recording' | 'closed' }
  | { phase: 'received' | 'submitted'; chunk: Pcm16Chunk };

function openSession(): VoiceSession {
  let state: SessionState = { phase: 'idle' };

  async function* events(): VoiceSession['events'] {
    if (state.phase === 'closed') return;
    yield { type: 'ready' };
    if (state.phase !== 'submitted') return;
    yield { type: 'audio', chunk: state.chunk };
    if (state.phase === 'submitted') yield { type: 'turn-complete' };
  }

  return {
    events: events(),
    startTurn() {
      if (state.phase !== 'idle') return false;
      state = { phase: 'recording' };
      return true;
    },
    sendAudio({ bytes, sampleRateHz }) {
      if (state.phase !== 'recording') return false;
      if (bytes.length === 0 || bytes.length % 2 !== 0) return false;
      if (!Number.isSafeInteger(sampleRateHz) || sampleRateHz <= 0) return false;
      state = { phase: 'received', chunk: { bytes: Uint8Array.from(bytes), sampleRateHz } };
      return true;
    },
    endTurn() {
      if (state.phase !== 'received') return false;
      state = { phase: 'submitted', chunk: state.chunk };
      return true;
    },
    close() {
      state = { phase: 'closed' };
    },
  };
}

export function createSimulatedVoiceProvider(): RealtimeVoiceProvider {
  return { openSession };
}
