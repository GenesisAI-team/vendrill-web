/** Mono, signed 16-bit little-endian PCM with no container header. */
export interface Pcm16Chunk {
  readonly bytes: Uint8Array;
  readonly sampleRateHz: number;
}

export type VoiceSessionEvent =
  | { readonly type: 'ready' }
  | { readonly type: 'audio'; readonly chunk: Pcm16Chunk }
  | { readonly type: 'interrupted' }
  | { readonly type: 'turn-complete' }
  | { readonly type: 'error'; readonly reason: 'transport' | 'protocol' }
  | { readonly type: 'closed'; readonly reason: 'local' | 'remote' | 'error' };

export interface VoiceSession {
  /**
   * One consumer per session. On interruption, discard any playback already handed to the consumer.
   * The session drops its own pending audio on interruption and closure.
   */
  readonly events: AsyncIterableIterator<VoiceSessionEvent, void>;
  /** Input methods return false when the operation is out of sequence or audio is invalid. */
  startTurn(): boolean;
  sendAudio(chunk: Pcm16Chunk): boolean;
  endTurn(): boolean;
  close(): void;
}

export interface RealtimeVoiceProvider {
  openSession(): VoiceSession;
}
