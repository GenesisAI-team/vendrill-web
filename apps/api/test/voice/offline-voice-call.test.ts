import { getEventListeners } from 'node:events';
import { expect, it, vi } from 'vitest';
import { runOfflineVoiceCall } from '../../src/application/voice/offline-voice-call.js';
import type { VoiceSessionEvent } from '../../src/application/voice/realtime-voice.js';

const pcm = { bytes: new Uint8Array([1, 2]), sampleRateHz: 16000 };
const ready = { type: 'ready' } as const;
const audio = {
  type: 'audio',
  chunk: { bytes: new Uint8Array([3, 4]), sampleRateHz: 24000 },
} as const;
const turnComplete = { type: 'turn-complete' } as const;

async function* stream(...events: Array<VoiceSessionEvent | Promise<VoiceSessionEvent>>) {
  for (const event of events) yield await event;
}

function createSession(events: ReturnType<typeof stream>) {
  return {
    events,
    startTurn: vi.fn(() => true),
    sendAudio: vi.fn(() => true),
    endTurn: vi.fn(() => true),
    close: vi.fn(),
  };
}

function createHarness(...events: Parameters<typeof stream>) {
  const session = createSession(stream(...events));
  return { session, provider: { openSession: vi.fn(() => session) }, onEvent: vi.fn() };
}

it('opens a session, sends one PCM turn, delivers audio and completion, then closes', async () => {
  const { session, provider, onEvent } = createHarness(ready, audio, turnComplete);

  expect(await runOfflineVoiceCall(provider, { pcm, onEvent })).toBe('completed');
  expect(provider.openSession).toHaveBeenCalledOnce();
  expect(session.startTurn).toHaveBeenCalledExactlyOnceWith();
  expect(session.sendAudio).toHaveBeenCalledExactlyOnceWith(pcm);
  expect(session.endTurn).toHaveBeenCalledExactlyOnceWith();
  expect(onEvent.mock.calls).toEqual([[audio], [turnComplete]]);
  expect(session.close).toHaveBeenCalledOnce();
  expect(session.startTurn).toHaveBeenCalledBefore(session.sendAudio);
  expect(session.sendAudio).toHaveBeenCalledBefore(session.endTurn);
  expect(session.endTurn).toHaveBeenCalledBefore(onEvent);
  expect(onEvent).toHaveBeenCalledBefore(session.close);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

it('waits for readiness and does not read events beyond the first completed turn', async () => {
  const readiness = deferred<VoiceSessionEvent>();
  const { session, provider, onEvent } = createHarness(readiness.promise, turnComplete, audio);
  const next = vi.spyOn(session.events, 'next');
  const call = runOfflineVoiceCall(provider, { pcm, onEvent });

  await Promise.resolve();
  expect(next).toHaveBeenCalledOnce();
  expect(session.startTurn).not.toHaveBeenCalled();
  expect(onEvent).not.toHaveBeenCalled();

  readiness.resolve(ready);
  expect(await call).toBe('completed');
  expect(onEvent.mock.calls).toEqual([[turnComplete]]);
  expect(next).toHaveBeenCalledTimes(2);
  expect(session.close).toHaveBeenCalledOnce();
});

it.each(['startTurn', 'sendAudio', 'endTurn'] as const)(
  'stops at an input rejection from %s',
  async (operation) => {
    const { session, provider, onEvent } = createHarness(ready, audio, turnComplete);
    session[operation].mockReturnValue(false);

    expect(await runOfflineVoiceCall(provider, { pcm, onEvent })).toBe('failed');
    expect(session.startTurn).toHaveBeenCalledOnce();
    expect(session.sendAudio).toHaveBeenCalledTimes(operation === 'startTurn' ? 0 : 1);
    expect(session.endTurn).toHaveBeenCalledTimes(operation === 'endTurn' ? 1 : 0);
    expect(onEvent).not.toHaveBeenCalled();
    expect(session.close).toHaveBeenCalledOnce();
  },
);

const remoteClose = { type: 'closed', reason: 'remote' } as const;
const providerError = { type: 'error', reason: 'protocol' } as const;
const invalidStreams = [
  { name: 'empty stream', events: [], sentTurn: false },
  { name: 'audio before ready', events: [audio], sentTurn: false },
  { name: 'closed before ready', events: [remoteClose], sentTurn: false },
  { name: 'second readiness event', events: [ready, ready], sentTurn: true },
  { name: 'early exhaustion', events: [ready], sentTurn: true },
  { name: 'error during response', events: [ready, providerError, remoteClose], sentTurn: true },
  { name: 'remote close during response', events: [ready, remoteClose], sentTurn: true },
] satisfies Array<{ name: string; events: VoiceSessionEvent[]; sentTurn: boolean }>;

it.each(invalidStreams)('fails and closes on $name', async ({ events, sentTurn }) => {
  const { session, provider, onEvent } = createHarness(...events);

  expect(await runOfflineVoiceCall(provider, { pcm, onEvent })).toBe('failed');
  expect(session.startTurn).toHaveBeenCalledTimes(sentTurn ? 1 : 0);
  expect(onEvent).not.toHaveBeenCalled();
  expect(session.close).toHaveBeenCalledOnce();
});

it('cancels before opening when the signal is already aborted', async () => {
  const { provider, onEvent } = createHarness(ready);
  const signal = AbortSignal.abort();

  expect(await runOfflineVoiceCall(provider, { pcm, onEvent, signal })).toBe('cancelled');
  expect(provider.openSession).not.toHaveBeenCalled();
  expect(onEvent).not.toHaveBeenCalled();
});

it('closes once on cancellation while waiting for readiness', async () => {
  const controller = new AbortController();
  const pending = deferred<VoiceSessionEvent>();
  const { session, provider, onEvent } = createHarness(pending.promise);
  session.close.mockImplementation(() => pending.resolve(ready));
  const call = runOfflineVoiceCall(provider, { pcm, onEvent, signal: controller.signal });

  controller.abort();
  expect(await call).toBe('cancelled');
  await session.events.return(undefined);
  expect(session.startTurn).not.toHaveBeenCalled();
  expect(onEvent).not.toHaveBeenCalled();
  expect(session.close).toHaveBeenCalledOnce();
});

it('cancels during delivery without forwarding a pending event or affecting another call', async () => {
  const controller = new AbortController();
  const entered = deferred<void>();
  const resume = deferred<void>();
  const first = createSession(stream(ready, audio, turnComplete));
  const second = createSession(stream(ready, turnComplete));
  const provider = {
    openSession: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
  };
  const consumeFirst = vi.fn(async () => {
    entered.resolve();
    await resume.promise;
  });
  const consumeSecond = vi.fn();
  const firstCall = runOfflineVoiceCall(provider, {
    pcm,
    onEvent: consumeFirst,
    signal: controller.signal,
  });

  await entered.promise;
  const secondCall = runOfflineVoiceCall(provider, { pcm, onEvent: consumeSecond });
  controller.abort();
  expect(await firstCall).toBe('cancelled');
  expect(await secondCall).toBe('completed');
  resume.resolve();
  await first.events.return(undefined);
  expect(provider.openSession).toHaveBeenCalledTimes(2);
  expect(consumeFirst.mock.calls).toEqual([[audio]]);
  expect(consumeSecond.mock.calls).toEqual([[turnComplete]]);
  expect(first.close).toHaveBeenCalledOnce();
  expect(second.close).toHaveBeenCalledOnce();
});

it('closes once if the consumer rejects and reports only a generic result', async () => {
  const { session, provider, onEvent } = createHarness(ready, audio, turnComplete);
  onEvent.mockRejectedValue(new Error('synthetic internal detail'));

  expect(await runOfflineVoiceCall(provider, { pcm, onEvent })).toBe('failed');
  expect(onEvent.mock.calls).toEqual([[audio]]);
  expect(session.close).toHaveBeenCalledOnce();
});

it('handles a thrown error opening the session without delivering it to the consumer', async () => {
  const { provider, onEvent } = createHarness();
  provider.openSession.mockImplementation(() => {
    throw new Error('synthetic open failure');
  });

  expect(await runOfflineVoiceCall(provider, { pcm, onEvent })).toBe('failed');
  expect(onEvent).not.toHaveBeenCalled();
});

it('reports a thrown close error without retrying closure', async () => {
  const { session, provider, onEvent } = createHarness(ready, turnComplete);
  session.close.mockImplementation(() => {
    throw new Error('synthetic close failure');
  });

  expect(await runOfflineVoiceCall(provider, { pcm, onEvent })).toBe('failed');
  expect(onEvent.mock.calls).toEqual([[turnComplete]]);
  expect(session.close).toHaveBeenCalledOnce();
});

it('does not deliver audio returned by a read already in progress at cancellation', async () => {
  const controller = new AbortController();
  const pendingAudio = deferred<VoiceSessionEvent>();
  const { session, provider, onEvent } = createHarness(ready, pendingAudio.promise);
  const next = vi.spyOn(session.events, 'next');
  const call = runOfflineVoiceCall(provider, { pcm, onEvent, signal: controller.signal });
  await vi.waitFor(() => expect(next).toHaveBeenCalledTimes(2));

  controller.abort();
  expect(await call).toBe('cancelled');
  pendingAudio.resolve(audio);
  await session.events.return(undefined);
  expect(onEvent).not.toHaveBeenCalled();
  expect(session.close).toHaveBeenCalledOnce();
});

it('detaches its abort listener after completion', async () => {
  const controller = new AbortController();
  const { session, provider, onEvent } = createHarness(ready, turnComplete);
  const call = runOfflineVoiceCall(provider, { pcm, onEvent, signal: controller.signal });

  expect(getEventListeners(controller.signal, 'abort')).toHaveLength(1);
  expect(await call).toBe('completed');
  expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0);
  controller.abort();
  expect(session.close).toHaveBeenCalledOnce();
});
