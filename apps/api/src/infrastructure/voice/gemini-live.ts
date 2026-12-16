import type {
  Pcm16Chunk,
  RealtimeVoiceProvider,
  VoiceSession,
  VoiceSessionEvent,
} from '../../application/voice/realtime-voice.js';
import { parseServerFrame, setupFrame } from './gemini-live-protocol.js';

export type GeminiTransportEvent =
  | { readonly type: 'message'; readonly text: string }
  | { readonly type: 'error' }
  | { readonly type: 'close' };

/** Ordered text frames over an already-open transport. Each session owns its transport. */
export interface GeminiTransport {
  listen(receive: (event: GeminiTransportEvent) => void): void;
  send(text: string): void;
  close(): void;
}

export function createGeminiLiveProvider(
  createTransport: () => GeminiTransport,
): RealtimeVoiceProvider {
  return { openSession: () => new GeminiVoiceSession(createTransport) };
}

class GeminiVoiceSession implements VoiceSession {
  readonly events = this.readEvents();

  private phase: 'setup' | 'ready' | 'closed' = 'setup';
  private inputOpen = false;
  private outputTurn: 'idle' | 'active' | 'interrupted' = 'idle';
  private transport?: GeminiTransport;
  private pending: VoiceSessionEvent[] = [];
  private wake?: () => void;

  constructor(createTransport: () => GeminiTransport) {
    try {
      this.transport = createTransport();
      this.transport.listen((event) => this.receive(event));
      this.send(setupFrame);
    } catch {
      this.finish('error', 'transport');
    }
  }

  startTurn(): boolean {
    if (this.phase !== 'ready' || this.inputOpen) return false;
    this.inputOpen = true;
    return this.send({ realtimeInput: { activityStart: {} } });
  }

  sendAudio({ bytes, sampleRateHz }: Pcm16Chunk): boolean {
    if (this.phase !== 'ready' || !this.inputOpen) return false;
    if (bytes.length === 0 || bytes.length % 2 !== 0) return false;
    if (!Number.isSafeInteger(sampleRateHz) || sampleRateHz <= 0) return false;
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
    if (this.phase !== 'ready' || !this.inputOpen) return false;
    this.inputOpen = false;
    if (this.outputTurn === 'idle') this.outputTurn = 'active';
    return this.send({ realtimeInput: { activityEnd: {} } });
  }

  close(): void {
    this.finish('local');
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

    if (this.phase === 'setup') {
      if (frame.ready) {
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
        this.enqueue({ type: 'audio', chunk });
      }
    }
    if (frame.turnComplete && this.outputTurn !== 'idle') {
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

  private discardAudio(): void {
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
