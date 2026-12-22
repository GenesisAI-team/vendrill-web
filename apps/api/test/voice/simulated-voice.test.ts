import { expect, it } from 'vitest';
import { createSimulatedVoiceProvider } from '../../src/infrastructure/voice/simulated-voice.js';

const pcm = { bytes: Uint8Array.of(0x10, 0x00), sampleRateHz: 16_000 };

it('rejects invalid PCM or turn operations and accepts one corrected input', async () => {
  const session = createSimulatedVoiceProvider().openSession();
  expect(await session.events.next()).toEqual({ value: { type: 'ready' }, done: false });
  expect(session.sendAudio(pcm)).toBe(false);
  expect(session.startTurn()).toBe(true);
  expect(session.startTurn()).toBe(false);
  expect(session.endTurn()).toBe(false);
  expect(session.sendAudio({ ...pcm, bytes: Uint8Array.of() })).toBe(false);
  expect(session.sendAudio({ ...pcm, bytes: Uint8Array.of(0x10) })).toBe(false);
  expect(session.sendAudio({ ...pcm, sampleRateHz: 1.5 })).toBe(false);
  expect(session.sendAudio({ ...pcm, sampleRateHz: 0 })).toBe(false);
  expect(session.sendAudio(pcm)).toBe(true);
  expect(session.sendAudio(pcm)).toBe(false);
  expect(session.endTurn()).toBe(true);
  expect(session.endTurn()).toBe(false);
  expect(await session.events.next()).toEqual({
    value: { type: 'audio', chunk: pcm },
    done: false,
  });
  expect(await session.events.next()).toEqual({ value: { type: 'turn-complete' }, done: false });
});

it.each(['before ready', 'after ready', 'after audio'] as const)(
  'ends its event stream after closing %s',
  async (timing) => {
    const session = createSimulatedVoiceProvider().openSession();
    if (timing !== 'before ready') {
      expect((await session.events.next()).value).toEqual({ type: 'ready' });
      expect(session.startTurn()).toBe(true);
      expect(session.sendAudio(pcm)).toBe(true);
    }
    if (timing === 'after audio') {
      expect(session.endTurn()).toBe(true);
      expect((await session.events.next()).value).toEqual({ type: 'audio', chunk: pcm });
    }
    session.close();
    expect((await session.events.next()).done).toBe(true);
    expect(session.startTurn()).toBe(false);
    expect(session.sendAudio(pcm)).toBe(false);
    expect(session.endTurn()).toBe(false);
  },
);
