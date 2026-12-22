import { expect, it } from 'vitest';
import { createSimulatedVoiceStreamProvider } from '../../src/infrastructure/voice/simulated-voice-stream.js';

const pcm = { bytes: Uint8Array.of(0x10, 0x00), sampleRateHz: 16_000 };

it('validates input and retains a copy only until the turn is drained', async () => {
  const session = createSimulatedVoiceStreamProvider().openSession();
  expect((await session.events.next()).value).toEqual({ type: 'ready' });
  expect(session.sendAudio(pcm)).toBe(false);
  expect(session.endTurn()).toBe(false);
  expect(session.startTurn()).toBe(true);
  expect(session.startTurn()).toBe(false);
  expect(session.sendAudio({ ...pcm, bytes: Uint8Array.of() })).toBe(false);
  expect(session.sendAudio({ ...pcm, bytes: Uint8Array.of(0x10) })).toBe(false);
  expect(session.sendAudio({ ...pcm, sampleRateHz: 8_000 })).toBe(false);
  expect(session.sendAudio({ ...pcm, bytes: new Uint8Array(131_074) })).toBe(false);

  const bytes = pcm.bytes.slice();
  for (let index = 0; index < 256; index++) expect(session.sendAudio({ ...pcm, bytes })).toBe(true);
  expect(session.sendAudio(pcm)).toBe(false);
  bytes.fill(0);
  expect(session.endTurn()).toBe(true);
  expect((await session.events.next()).value).toEqual({ type: 'audio', chunk: pcm });
  session.close();
  expect((await session.events.next()).done).toBe(true);
});

it('releases pending reads and ignores work after cancellation', async () => {
  const session = createSimulatedVoiceStreamProvider().openSession();
  expect((await session.events.next()).value).toEqual({ type: 'ready' });
  const pending = session.events.next();
  session.close();
  expect((await pending).done).toBe(true);
  expect(session.startTurn()).toBe(false);
  expect(session.sendAudio(pcm)).toBe(false);
  expect(session.endTurn()).toBe(false);
});

it('ends without readiness if closed before the first read', async () => {
  const session = createSimulatedVoiceStreamProvider().openSession();
  session.close();
  expect((await session.events.next()).done).toBe(true);
});

it('suppresses turn-complete if closed after yielding the last chunk', async () => {
  const session = createSimulatedVoiceStreamProvider().openSession();
  expect((await session.events.next()).value).toEqual({ type: 'ready' });
  expect(session.startTurn()).toBe(true);
  expect(session.sendAudio(pcm)).toBe(true);
  expect(session.endTurn()).toBe(true);
  expect((await session.events.next()).value).toEqual({ type: 'audio', chunk: pcm });
  session.close();
  expect((await session.events.next()).done).toBe(true);
});
