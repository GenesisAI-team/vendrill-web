import { describe, expect, it, vi } from 'vitest';
import { runOfflineVoiceCall } from '../../src/application/voice/offline-voice-call.js';
import type {
  RealtimeVoiceProvider,
  VoiceSession,
} from '../../src/application/voice/realtime-voice.js';
import {
  createGeminiLiveProvider,
  type GeminiTransport,
  type GeminiTransportEvent,
} from '../../src/infrastructure/voice/gemini-live.js';

function createHarness(options?: Parameters<typeof createGeminiLiveProvider>[1]) {
  const sent: unknown[] = [];
  const listeners: Array<(event: GeminiTransportEvent) => void> = [];
  const emit = (event: GeminiTransportEvent) => {
    for (const listener of listeners) listener(event);
  };
  const transport: GeminiTransport = {
    listen: (receive) => listeners.push(receive),
    send: (text) => sent.push(JSON.parse(text) as unknown),
    close: vi.fn(() => emit({ type: 'close' })),
  };
  const factory = vi.fn(() => transport);
  const provider: RealtimeVoiceProvider = createGeminiLiveProvider(factory, options);
  const frame = (value: unknown) => emit({ type: 'message', text: JSON.stringify(value) });
  const ready = () => frame({ setupComplete: {} });
  const openReady = () => {
    const session = provider.openSession();
    ready();
    return session;
  };
  return { sent, transport, factory, provider, emit, frame, ready, openReady };
}

function audioPart(data = 'AQI=', mimeType = 'audio/pcm;rate=24000') {
  return { inlineData: { data, mimeType } };
}

async function readEvent(session: VoiceSession) {
  return (await session.events.next()).value;
}

const pcm = { bytes: new Uint8Array([1, 2]), sampleRateHz: 16000 };
const output = { type: 'audio', chunk: { bytes: new Uint8Array([1, 2]), sampleRateHz: 24000 } };

describe('Gemini Live offline', () => {
  it('sends setup first, gates input until ready and signals readiness once', async () => {
    const harness = createHarness();
    expect(harness.factory).not.toHaveBeenCalled();
    const session = harness.provider.openSession();
    expect(harness.factory).toHaveBeenCalledOnce();
    expect(harness.sent).toEqual([
      {
        setup: {
          model: 'models/gemini-4-live',
          generationConfig: { responseModalities: ['AUDIO'] },
          realtimeInputConfig: {
            automaticActivityDetection: { disabled: true },
            activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
          },
        },
      },
    ]);
    expect(session.startTurn()).toBe(false);
    expect(session.sendAudio(pcm)).toBe(false);
    expect(session.endTurn()).toBe(false);
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });
    harness.ready();
    harness.ready();
    session.close();
    expect(await readEvent(session)).toEqual({ type: 'ready' });
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'local' });
    expect(await session.events.next()).toMatchObject({ done: true });
  });

  it('streams input and output PCM with manual boundaries and keeps equal audio chunks', async () => {
    const harness = createHarness();
    const session = harness.openReady();
    expect(await readEvent(session)).toEqual({ type: 'ready' });
    expect(session.endTurn()).toBe(false);
    expect(session.sendAudio(pcm)).toBe(false);
    expect(session.startTurn()).toBe(true);
    expect(session.startTurn()).toBe(false);
    expect(session.sendAudio({ ...pcm, bytes: new Uint8Array() })).toBe(false);
    expect(session.sendAudio({ ...pcm, bytes: new Uint8Array([1]) })).toBe(false);
    expect(session.sendAudio({ ...pcm, sampleRateHz: 0 })).toBe(false);
    expect(session.sendAudio({ ...pcm, sampleRateHz: 1.5 })).toBe(false);
    expect(session.sendAudio(pcm)).toBe(true);
    expect(session.sendAudio({ ...pcm, sampleRateHz: 8000 })).toBe(true);
    expect(session.endTurn()).toBe(true);
    expect(session.endTurn()).toBe(false);
    expect(harness.sent.slice(1)).toEqual([
      { realtimeInput: { activityStart: {} } },
      { realtimeInput: { audio: { data: 'AQI=', mimeType: 'audio/pcm;rate=16000' } } },
      { realtimeInput: { audio: { data: 'AQI=', mimeType: 'audio/pcm;rate=8000' } } },
      { realtimeInput: { activityEnd: {} } },
    ]);
    const waiting = readEvent(session);
    harness.frame({
      serverContent: {
        modelTurn: { parts: [{ text: 'ignored' }, audioPart(), audioPart('AQI=', 'audio/pcm')] },
      },
    });
    expect(await waiting).toEqual(output);
    expect(await readEvent(session)).toEqual(output);
    harness.frame({ serverContent: { turnComplete: true } });
    harness.frame({ serverContent: { turnComplete: true } });
    session.close();
    expect(await readEvent(session)).toEqual({ type: 'turn-complete' });
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'local' });
  });

  it('drops queued, same-frame and late audio at interruption and resumes on the next turn', async () => {
    const harness = createHarness();
    const session = harness.openReady();
    await readEvent(session);
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });
    expect(await readEvent(session)).toEqual(output);
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });
    expect(session.startTurn()).toBe(true);
    expect(session.sendAudio(pcm)).toBe(true);
    expect(session.endTurn()).toBe(true);
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] }, interrupted: true } });
    harness.frame({ serverContent: { interrupted: true } });
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });
    harness.frame({ serverContent: { turnComplete: true } });
    harness.frame({ serverContent: { interrupted: true } });
    expect(await readEvent(session)).toEqual({ type: 'interrupted' });
    expect(await readEvent(session)).toEqual({ type: 'turn-complete' });
    expect(session.startTurn()).toBe(true);
    expect(session.endTurn()).toBe(true);
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] }, turnComplete: true } });
    expect(await readEvent(session)).toEqual(output);
    expect(await readEvent(session)).toEqual({ type: 'turn-complete' });
    session.close();
  });

  it('reports transport error and closure once and drops pending audio', async () => {
    const harness = createHarness();
    const session = harness.openReady();
    await readEvent(session);
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });
    harness.emit({ type: 'error' });
    harness.emit({ type: 'error' });
    harness.emit({ type: 'close' });
    harness.ready();
    session.close();
    expect(session.startTurn()).toBe(false);
    expect(session.endTurn()).toBe(false);
    expect(session.sendAudio(pcm)).toBe(false);
    expect(harness.transport.close).toHaveBeenCalledOnce();
    expect(await readEvent(session)).toEqual({ type: 'error', reason: 'transport' });
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'error' });
    expect(await session.events.next()).toMatchObject({ done: true });
  });

  it('reports a remote closure before ready and ignores later events', async () => {
    const harness = createHarness();
    const session = harness.provider.openSession();
    harness.emit({ type: 'close' });
    harness.emit({ type: 'close' });
    harness.ready();
    session.close();
    expect(harness.transport.close).not.toHaveBeenCalled();
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'remote' });
    expect(await session.events.next()).toMatchObject({ done: true });
  });

  it.each([
    '{',
    'null',
    '{"setupComplete":true}',
    '{"serverContent":[]}',
    '{"serverContent":{"modelTurn":{"parts":null}}}',
    '{"serverContent":{"modelTurn":{"parts":[null]}}}',
    '{"serverContent":{"interrupted":"yes"}}',
    '{"serverContent":{"modelTurn":{"parts":[{"inlineData":{"data":"AQI="}}]}}}',
    '{"serverContent":{"modelTurn":{"parts":[{"inlineData":{"mimeType":"audio/pcm"}}]}}}',
    '{"serverContent":{"modelTurn":{"parts":[{"inlineData":{"mimeType":"audio/pcm","data":""}}]}}}',
    '{"serverContent":{"modelTurn":{"parts":[{"inlineData":{"mimeType":"audio/pcm","data":"!!!"}}]}}}',
    '{"serverContent":{"modelTurn":{"parts":[{"inlineData":{"mimeType":"audio/pcm","data":"AQ=="}}]}}}',
  ])('fails once for invalid protocol frame %s', async (text) => {
    const harness = createHarness();
    const session = harness.openReady();
    await readEvent(session);
    harness.emit({ type: 'message', text });
    expect(await readEvent(session)).toEqual({ type: 'error', reason: 'protocol' });
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'error' });
    expect(await session.events.next()).toMatchObject({ done: true });
    expect(harness.transport.close).toHaveBeenCalledOnce();
  });

  it('ignores unrelated messages and non-PCM parts', async () => {
    const harness = createHarness();
    const session = harness.openReady();
    await readEvent(session);
    harness.frame({ usageMetadata: {} });
    harness.frame({ serverContent: { generationComplete: true } });
    harness.frame({
      serverContent: {
        modelTurn: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AQI=' } }] },
      },
    });
    session.close();
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'local' });
    expect(await session.events.next()).toMatchObject({ done: true });
  });

  it.each(['factory', 'listen', 'setup', 'audio', 'close'] as const)(
    'normalizes a synchronous %s failure and closes any owned transport once',
    async (operation) => {
      const fail = () => {
        throw new Error('Synthetic transport fault');
      };
      const harness = createHarness();
      if (operation === 'factory') harness.factory.mockImplementation(fail);
      if (operation === 'listen') harness.transport.listen = fail;
      if (operation === 'setup') harness.transport.send = fail;
      const session = harness.provider.openSession();
      if (operation === 'audio' || operation === 'close') {
        harness.ready();
        expect(await readEvent(session)).toEqual({ type: 'ready' });
        if (operation === 'audio') {
          expect(session.startTurn()).toBe(true);
          harness.transport.send = fail;
          expect(session.sendAudio(pcm)).toBe(false);
        } else {
          vi.mocked(harness.transport.close).mockImplementation(fail);
          session.close();
        }
      }
      session.close();
      expect(harness.transport.close).toHaveBeenCalledTimes(operation === 'factory' ? 0 : 1);
      expect(await readEvent(session)).toEqual({ type: 'error', reason: 'transport' });
      expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'error' });
      expect(await session.events.next()).toMatchObject({ done: true });
    },
  );

  it('skips setup when the transport closes during listener registration', async () => {
    const harness = createHarness();
    harness.transport.listen = (receive) => receive({ type: 'close' });
    const session = harness.provider.openSession();
    expect(harness.sent).toEqual([]);
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'remote' });
    expect(await session.events.next()).toMatchObject({ done: true });
  });

  it('expires setup exactly once and ignores a late acknowledgement', async () => {
    vi.useFakeTimers();
    try {
      const harness = createHarness({ setupTimeoutMs: 100 });
      const session = harness.provider.openSession();
      await vi.advanceTimersByTimeAsync(99);
      expect(harness.transport.close).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      harness.ready();
      expect(await readEvent(session)).toEqual({ type: 'error', reason: 'transport' });
      expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'error' });
      expect(await session.events.next()).toMatchObject({ done: true });
      expect(harness.transport.close).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['ready', 'close'] as const)('clears the setup deadline on %s', async (event) => {
    vi.useFakeTimers();
    try {
      const harness = createHarness({ setupTimeoutMs: 100 });
      const session = harness.provider.openSession();
      if (event === 'ready') harness.ready();
      else session.close();
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(100);
      expect(harness.transport.close).toHaveBeenCalledTimes(event === 'ready' ? 0 : 1);
      session.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it('isolates sanitized usage reporting failures from the media stream', async () => {
    const reportUsage = vi.fn(() => {
      throw new Error('Logger failed');
    });
    const harness = createHarness({ reportUsage });
    const session = harness.openReady();
    expect(await readEvent(session)).toEqual({ type: 'ready' });
    harness.frame({
      usageMetadata: {
        promptTokenCount: 0,
        responseTokenCount: -1,
        thoughtsTokenCount: 3.5,
        totalTokenCount: '8',
        cachedContentTokenCount: 2,
        unexpected: 'voice data',
      },
      serverContent: { modelTurn: { parts: [audioPart()] }, turnComplete: true },
    });
    expect(reportUsage.mock.calls).toEqual([[{ promptTokenCount: 0, cachedContentTokenCount: 2 }]]);
    expect(await readEvent(session)).toEqual(output);
    expect(await readEvent(session)).toEqual({ type: 'turn-complete' });
    session.close();
  });

  it.each(
    [
      [audioPart(Buffer.alloc(128 * 1024).toString('base64'))],
      Array.from({ length: 256 }, () => audioPart()),
    ].map((parts) => ({ parts })),
  )('fails a stalled consumer when its PCM queue is full %#', async ({ parts }) => {
    const harness = createHarness();
    const session = harness.openReady();
    expect(await readEvent(session)).toEqual({ type: 'ready' });
    harness.frame({ serverContent: { modelTurn: { parts } } });
    // The full queue is allowed. The additional fragment closes the session.
    expect(harness.transport.close).not.toHaveBeenCalled();
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });
    expect(await readEvent(session)).toEqual({ type: 'error', reason: 'protocol' });
    expect(await readEvent(session)).toEqual({ type: 'closed', reason: 'error' });
    expect(harness.transport.close).toHaveBeenCalledOnce();
  });

  it('uses a fresh transport for each session', async () => {
    const transport = () => ({ listen: vi.fn(), send: vi.fn(), close: vi.fn() });
    const first = transport();
    const second = transport();
    const provider = createGeminiLiveProvider(
      vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
    );
    const firstSession = provider.openSession();
    const secondSession = provider.openSession();
    firstSession.close();
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.close).not.toHaveBeenCalled();
    secondSession.close();
    expect(await readEvent(secondSession)).toEqual({ type: 'closed', reason: 'local' });
  });
});

it('delivers one voice turn in process and drops queued, same-frame and late interrupted audio', async () => {
  const harness = createHarness();
  const onEvent = vi.fn();
  onEvent.mockImplementationOnce(() => {
    harness.frame({ serverContent: { modelTurn: { parts: [audioPart('AwQ=')] } } });
    harness.frame({
      serverContent: { modelTurn: { parts: [audioPart('BQY=')] }, interrupted: true },
    });
    harness.frame({
      serverContent: { modelTurn: { parts: [audioPart('Bwg=')] }, turnComplete: true },
    });
  });

  const call = runOfflineVoiceCall(harness.provider, { pcm, onEvent });
  expect(harness.sent).toHaveLength(1);
  harness.ready();
  await vi.waitFor(() => expect(harness.sent).toHaveLength(4));
  expect(harness.sent.slice(1)).toEqual([
    { realtimeInput: { activityStart: {} } },
    { realtimeInput: { audio: { data: 'AQI=', mimeType: 'audio/pcm;rate=16000' } } },
    { realtimeInput: { activityEnd: {} } },
  ]);
  harness.frame({ serverContent: { modelTurn: { parts: [audioPart()] } } });

  expect(await call).toBe('completed');
  expect(onEvent.mock.calls).toEqual([
    [output],
    [{ type: 'interrupted' }],
    [{ type: 'turn-complete' }],
  ]);
  expect(harness.factory).toHaveBeenCalledOnce();
  expect(harness.transport.close).toHaveBeenCalledOnce();
});
