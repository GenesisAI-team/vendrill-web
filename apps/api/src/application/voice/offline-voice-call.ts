import type {
  Pcm16Chunk,
  RealtimeVoiceProvider,
  VoiceSession,
  VoiceSessionEvent,
} from './realtime-voice.js';

export type OfflineVoiceCallEvent = Extract<
  VoiceSessionEvent,
  { type: 'audio' | 'interrupted' | 'turn-complete' }
>;

type OfflineVoiceCall = {
  readonly pcm: Pcm16Chunk;
  readonly onEvent: (event: OfflineVoiceCallEvent) => void | Promise<void>;
  readonly signal?: AbortSignal;
};

type OfflineVoiceCallResult = 'completed' | 'cancelled' | 'failed';

export async function runOfflineVoiceCall(
  provider: RealtimeVoiceProvider,
  call: OfflineVoiceCall,
): Promise<OfflineVoiceCallResult> {
  const { signal } = call;
  if (signal?.aborted) return 'cancelled';

  const listener = new AbortController();
  const cancelled = new Promise<OfflineVoiceCallResult>((resolve) => {
    signal?.addEventListener('abort', () => resolve('cancelled'), {
      signal: listener.signal,
    });
  });

  try {
    const session = provider.openSession();
    try {
      return await Promise.race([runTurn(session, call), cancelled]);
    } finally {
      session.close();
    }
  } catch {
    return 'failed';
  } finally {
    listener.abort();
  }
}

async function runTurn(
  session: VoiceSession,
  { pcm, onEvent, signal }: OfflineVoiceCall,
): Promise<OfflineVoiceCallResult> {
  const { value: firstEvent } = await session.events.next();
  if (signal?.aborted) return 'cancelled';
  if (firstEvent?.type !== 'ready') return 'failed';
  if (!session.startTurn() || !session.sendAudio(pcm) || !session.endTurn()) return 'failed';

  for await (const event of session.events) {
    if (signal?.aborted) return 'cancelled';
    if (event.type === 'ready' || event.type === 'error' || event.type === 'closed') {
      return 'failed';
    }
    await onEvent(event);
    if (event.type === 'turn-complete') return 'completed';
  }
  return 'failed';
}
