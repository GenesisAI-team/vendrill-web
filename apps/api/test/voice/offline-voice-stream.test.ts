import { expect, it, vi } from 'vitest';
import {
  createOfflineVoiceStream,
  maxTurnBytes,
  maxTurnChunks,
} from '../../src/application/voice/offline-voice-stream.js';
import type {
  VoiceSession,
  VoiceSessionEvent,
} from '../../src/application/voice/realtime-voice.js';
import { deferred } from '../fixtures/deferred.js';

const ready = { type: 'ready' } as const;
const chunk = { bytes: Uint8Array.of(0x10, 0x00), sampleRateHz: 16_000 };
const audio = { type: 'audio', chunk } as const;
const interrupted = { type: 'interrupted' } as const;
const complete = { type: 'turn-complete' } as const;

function setup(...output: VoiceSessionEvent[]) {
  const submitted = deferred<void>();
  async function* events(): VoiceSession['events'] {
    yield ready;
    await submitted.promise;
    yield* output;
  }
  const session: VoiceSession = {
    events: events(),
    startTurn: vi.fn(() => true),
    sendAudio: vi.fn(() => true),
    endTurn: vi.fn(() => {
      submitted.resolve();
      return true;
    }),
    close: vi.fn(() => submitted.resolve()),
  };
  const deliver = vi.fn<(event: VoiceSessionEvent) => Promise<void>>().mockResolvedValue(undefined);
  const stream = createOfflineVoiceStream(session, deliver);
  return { stream, session, deliver };
}

it('serializes provider reads by delivery and waits for interruption notification', async () => {
  const { stream, session, deliver } = setup(audio, interrupted, audio, complete);
  const sending = deferred<void>();
  const cancelling = deferred<void>();
  deliver.mockImplementation(async ({ type }) => {
    if (type === 'audio') await sending.promise;
    if (type === 'interrupted') await cancelling.promise;
    if (type === 'turn-complete') stream.close();
  });
  const next = vi.spyOn(session.events, 'next');
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  expect(stream.sendAudio(chunk)).toBe(true);
  expect(stream.endTurn()).toBe(true);
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(audio));
  expect(next).toHaveBeenCalledTimes(2);

  const interrupt = stream.interrupt();
  expect(deliver.mock.calls).toEqual([[ready], [audio], [interrupted]]);
  sending.resolve();
  await vi.waitFor(() => expect(next).toHaveBeenCalledTimes(5));
  expect(deliver).toHaveBeenCalledTimes(3);

  cancelling.resolve();
  await expect(interrupt).resolves.toBe(true);
  await run;
  expect(deliver.mock.calls).toEqual([[ready], [audio], [interrupted], [complete]]);
  stream.close();
  expect(session.close).toHaveBeenCalledTimes(1);
});

it('relays provider interruption once and rejects PCM after it', async () => {
  const { stream, deliver } = setup(interrupted, interrupted, audio, complete);
  deliver.mockImplementation(async ({ type }) => {
    if (type === 'turn-complete') stream.close();
  });
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  expect(stream.endTurn()).toBe(true);
  await run;
  expect(deliver.mock.calls).toEqual([[ready], [interrupted], [complete]]);
});

it('rejects invalid client operations without writing to the port', async () => {
  const { stream, session, deliver } = setup();
  expect(stream.startTurn()).toBe(false);
  expect(stream.sendAudio(chunk)).toBe(false);
  expect(stream.endTurn()).toBe(false);
  await expect(stream.interrupt()).resolves.toBe(false);
  expect(session.startTurn).not.toHaveBeenCalled();
  expect(session.sendAudio).not.toHaveBeenCalled();
  expect(session.endTurn).not.toHaveBeenCalled();
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  expect(stream.startTurn()).toBe(false);
  stream.close();
  await run;
});

it.each(['startTurn', 'sendAudio', 'endTurn'] as const)('reports a rejected %s', async (method) => {
  const { stream, session, deliver } = setup();
  vi.mocked(session[method]).mockReturnValue(false);
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  if (method !== 'startTurn') expect(stream.startTurn()).toBe(true);
  const operation = method === 'sendAudio' ? () => stream.sendAudio(chunk) : stream[method];
  expect(operation).toThrow('Voice session rejected an operation');
  stream.close();
  await run;
});

it.each([
  [maxTurnBytes / 4096, { ...chunk, bytes: new Uint8Array(4096) }],
  [maxTurnChunks, chunk],
])('accepts precisely the input limit at %s fragments', async (count, pcm) => {
  const { stream, session, deliver } = setup();
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  for (let index = 0; index < count; index++) expect(stream.sendAudio(pcm)).toBe(true);
  expect(stream.sendAudio(pcm)).toBe(false);
  expect(session.sendAudio).toHaveBeenCalledTimes(count);
  stream.close();
  await run;
});

it.each([
  [maxTurnBytes / 4096, { ...audio, chunk: { ...chunk, bytes: new Uint8Array(4096) } }],
  [maxTurnChunks, audio],
])('rejects output exceeding the limit at %s fragments', async (count, fragment) => {
  const { stream, deliver } = setup(...Array<VoiceSessionEvent>(count + 1).fill(fragment));
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  expect(stream.endTurn()).toBe(true);
  await expect(run).rejects.toThrow('Voice session exceeded the output limit');
  expect(deliver).toHaveBeenCalledTimes(count + 1);
  stream.close();
});

it('stops without sending completion if closed while an interruption is being delivered', async () => {
  const { stream, deliver } = setup(complete);
  const sending = deferred<void>();
  deliver.mockImplementation(async ({ type }) => {
    if (type === 'interrupted') await sending.promise;
  });
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  const interrupt = stream.interrupt();
  // Let the reader reach turn-complete while delivery of interrupted is blocked.
  await new Promise<void>((resolve) => setImmediate(resolve));
  stream.close();
  sending.resolve();
  await interrupt;
  await run;
  expect(deliver.mock.calls).toEqual([[ready], [interrupted]]);
});

it.each([
  { type: 'error', reason: 'transport' },
  { type: 'closed', reason: 'remote' },
  ready,
] as const)('rejects unexpected $type during output', async (event) => {
  const { stream, deliver } = setup(event);
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  expect(stream.endTurn()).toBe(true);
  await expect(run).rejects.toThrow('Unexpected voice session event');
  stream.close();
});

it('rejects unsolicited audio before readiness', async () => {
  const { session, deliver } = setup();
  async function* events(): VoiceSession['events'] {
    yield audio;
  }
  const stream = createOfflineVoiceStream({ ...session, events: events() }, deliver);
  await expect(stream.run()).rejects.toThrow('Voice session ended before hang-up');
  expect(deliver).not.toHaveBeenCalled();
  stream.close();
});

it('ignores a final provider event returned after cancellation', async () => {
  const { stream, deliver } = setup(complete);
  const run = stream.run();
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledWith(ready));
  expect(stream.startTurn()).toBe(true);
  stream.close();
  await run;
  expect(deliver.mock.calls).toEqual([[ready]]);
});
