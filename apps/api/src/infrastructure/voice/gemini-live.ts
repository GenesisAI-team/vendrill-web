import type {
  Pcm16Chunk,
  RealtimeVoiceProvider,
  VoiceSession,
  VoiceSessionEvent,
} from '../../application/voice/realtime-voice.js';
import { maxTurnBytes, maxTurnChunks } from '../../application/voice/offline-voice-stream.js';
import type { createOfflinePcmOutput } from './gemini-live-pcm.js';
import { type GeminiUsage, parseServerFrame, setupFrame } from './gemini-live-protocol.js';

export type GeminiTransportEvent =
  | { readonly type: 'message'; readonly text: string }
  | { readonly type: 'error' }
  | { readonly type: 'close' };

/** Ordered JSON frames. A transport connecting asynchronously retains only the initial setup. */
export interface GeminiTransport {
  listen(receive: (event: GeminiTransportEvent) => void): void;
  send(text: string): void;
  close(): void;
}

interface GeminiLiveOptions {
  readonly setupTimeoutMs?: number;
  readonly completeSilentTurns?: boolean;
  readonly createOutput?: () => ReturnType<typeof createOfflinePcmOutput>;
  readonly reportUsage?: (usage: GeminiUsage) => void;
}

export function createGeminiLiveProvider(
  createTransport: () => GeminiTransport,
  options: GeminiLiveOptions = {},
): RealtimeVoiceProvider {
  return { openSession: () => new GeminiVoiceSession(createTransport, options) };
}

class GeminiVoiceSession implements VoiceSession {
  readonly events = this.readEvents();

  private phase: 'setup' | 'ready' | 'closed' = 'setup';
  private input: 'idle' | 'silent' | 'streaming' = 'idle';
  private outputTurn: 'idle' | 'active' | 'interrupted' = 'idle';
  private transport?: GeminiTransport;
  private pending: VoiceSessionEvent[] = [];
  private wake?: () => void;
  private setupDeadline?: ReturnType<typeof setTimeout>;
  private readonly output;
  private pendingAudioBytes = 0;

  constructor(
    createTransport: () => GeminiTransport,
    private readonly options: GeminiLiveOptions,
  ) {
    this.output = options.createOutput?.();
    if (options.setupTimeoutMs !== undefined) {
      this.setupDeadline = setTimeout(
        () => this.finish('error', 'transport'),
        options.setupTimeoutMs,
      );
    }
    try {
      this.transport = createTransport();
      this.transport.listen((event) => this.receive(event));
      this.send(setupFrame);
    } catch {
      this.finish('error', 'transport');
    }
  }

  startTurn(): boolean {
    if (this.phase !== 'ready' || this.input !== 'idle') return false;
    if (this.options.completeSilentTurns) {
      this.input = 'silent';
      return true;
    }
    return this.beginActivity();
  }

  sendAudio({ bytes, sampleRateHz }: Pcm16Chunk): boolean {
    if (this.phase !== 'ready' || this.input === 'idle') return false;
    if (bytes.length === 0 || bytes.length % 2 !== 0) return false;
    if (!Number.isSafeInteger(sampleRateHz) || sampleRateHz <= 0) return false;
    if (this.input === 'silent' && !this.beginActivity()) return false;
    return this.send({
      realtimeInput: {
        audio: {
          data: Buffer.from(bytes).toString('base64'),
          mimeType: `audio/pcm;rate=${sampleRateHz}`,
        },
      },
    });
  }

  endTurn(): boolean {
    if (this.phase !== 'ready' || this.input === 'idle') return false;
    const silent = this.input === 'silent';
    this.input = 'idle';
    if (silent) {
      this.enqueue({ type: 'turn-complete' });
      return true;
    }
    if (this.outputTurn === 'idle') this.outputTurn = 'active';
    return this.send({ realtimeInput: { activityEnd: {} } });
  }

  close(): void {
    this.finish('local');
  }

  private beginActivity(): boolean {
    this.input = 'streaming';
    return this.send({ realtimeInput: { activityStart: {} } });
  }

  private send(frame: object): boolean {
    const transport = this.transport;
    if (!transport) return false;
    try {
      transport.send(JSON.stringify(frame));
      return true;
    } catch {
      this.finish('error', 'transport');
      return false;
    }
  }

  private receive(event: GeminiTransportEvent): void {
    if (this.phase === 'closed') return;
    if (event.type === 'close') {
      this.finish('remote');
      return;
    }
    if (event.type === 'error') {
      this.finish('error', 'transport');
      return;
    }

    let frame;
    try {
      frame = parseServerFrame(event.text);
    } catch {
      this.finish('error', 'protocol');
      return;
    }

    if (frame.usage) {
      try {
        this.options.reportUsage?.(frame.usage);
      } catch {
        // Observability must not affect audio or closure.
      }
    }
    if (frame.goAway) {
      this.finish('error', 'transport');
      return;
    }
    if (this.phase === 'setup') {
      if (frame.ready) {
        clearTimeout(this.setupDeadline);
        this.phase = 'ready';
        this.enqueue({ type: 'ready' });
      }
      return;
    }

    if (frame.interrupted && this.outputTurn === 'active') {
      this.outputTurn = 'interrupted';
      this.discardAudio();
      this.enqueue({ type: 'interrupted' });
    }
    if (!frame.interrupted && this.outputTurn !== 'interrupted') {
      for (const chunk of frame.audio) {
        this.outputTurn = 'active';
        for (const output of this.output?.convert(chunk) ?? [chunk]) {
          if (!this.enqueueAudio(output)) return;
        }
      }
    }
    if (frame.turnComplete && this.outputTurn !== 'idle') {
      this.output?.reset();
      this.outputTurn = 'idle';
      this.enqueue({ type: 'turn-complete' });
    }
  }

  private finish(
    reason: Extract<VoiceSessionEvent, { type: 'closed' }>['reason'],
    error?: Extract<VoiceSessionEvent, { type: 'error' }>['reason'],
  ): void {
    if (this.phase === 'closed') return;
    this.phase = 'closed';
    clearTimeout(this.setupDeadline);
    this.discardAudio();
    const transport = this.transport;
    this.transport = undefined;
    if (reason !== 'remote') {
      try {
        transport?.close();
      } catch {
        error ??= 'transport';
        reason = 'error';
      }
    }
    if (error) this.enqueue({ type: 'error', reason: error });
    this.enqueue({ type: 'closed', reason });
  }

  private enqueueAudio(chunk: Pcm16Chunk): boolean {
    const bytes = this.pendingAudioBytes + chunk.bytes.length;
    if (bytes > maxTurnBytes || this.pending.length >= maxTurnChunks) {
      this.finish('error', 'protocol');
      return false;
    }
    this.pendingAudioBytes = bytes;
    this.enqueue({ type: 'audio', chunk });
    return true;
  }

  private discardAudio(): void {
    this.output?.reset();
    this.pendingAudioBytes = 0;
    this.pending = this.pending.filter((event) => event.type !== 'audio');
  }

  private enqueue(event: VoiceSessionEvent): void {
    this.pending.push(event);
    this.wake?.();
  }

  private async *readEvents(): AsyncIterableIterator<VoiceSessionEvent, void> {
    while (true) {
      const event = this.pending.shift();
      if (event) {
        if (event.type === 'audio') this.pendingAudioBytes -= event.chunk.bytes.length;
        yield event;
      } else if (this.phase === 'closed') {
        return;
      } else {
        await new Promise<void>((resolve) => {
          this.wake = resolve;
        });
        this.wake = undefined;
      }
    }
  }
}
