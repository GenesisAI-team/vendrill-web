import { describe, expect, it } from 'vitest';
import { createOfflinePcmOutput } from '../../src/infrastructure/voice/gemini-live-pcm.js';

function pcm(samples: readonly number[]) {
  // A nonzero byte offset catches reads from outside the chunk view.
  const bytes = Buffer.alloc(samples.length * 2 + 2).subarray(2);
  samples.forEach((value, index) => bytes.writeInt16LE(value, index * 2));
  return { bytes, sampleRateHz: 24000 };
}

describe('24 kHz to 16 kHz PCM at the WebSocket boundary', () => {
  it('preserves the sample phase across arbitrary packet boundaries', () => {
    const resampler = createOfflinePcmOutput();
    const input = [-32768, 32767, 1, 21, -21, 21, -8, 2];
    const expected = pcm([-10923, 10923, 7, 7, -5]).bytes;

    const singlePacket = [...createOfflinePcmOutput().convert(pcm(input))];
    expect(singlePacket).toEqual([{ bytes: expected, sampleRateHz: 16000 }]);
    const splitSamples = input.flatMap((sample) => [...resampler.convert(pcm([sample]))]);
    expect(splitSamples.map(({ sampleRateHz }) => sampleRateHz)).toEqual(Array(5).fill(16000));
    expect(Buffer.concat(splitSamples.map(({ bytes }) => bytes))).toEqual(expected);
  });

  it('resets fractional state between independent turns', () => {
    const resampler = createOfflinePcmOutput();
    expect([...resampler.convert(pcm([15]))]).toEqual([]);
    resampler.reset();
    expect([...resampler.convert(pcm([0, 0, 0]))]).toEqual([
      { bytes: pcm([0, 0]).bytes, sampleRateHz: 16000 },
    ]);
  });

  it('splits output into complete PCM frames of at most 4096 bytes', () => {
    const resampler = createOfflinePcmOutput();
    const samples = Array.from({ length: 3075 }, (_, i) => (i % 3) * 30);
    const output = [...resampler.convert(pcm(samples))];
    expect(output.map(({ bytes }) => bytes.length)).toEqual([4096, 4]);
    expect(Buffer.concat(output.map(({ bytes }) => bytes))).toEqual(
      pcm(Array.from({ length: 2050 }, (_, i) => (i % 2 === 0 ? 10 : 50))).bytes,
    );
  });
});
