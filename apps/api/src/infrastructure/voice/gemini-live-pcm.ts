import type { Pcm16Chunk } from '../../application/voice/realtime-voice.js';

const frameBytes = 4_096;

/** Converts Gemini's 24 kHz samples into the existing 16 kHz WebSocket format. */
export function createOfflinePcmOutput() {
  let weight = 0;
  let sum = 0;

  return {
    reset() {
      weight = sum = 0;
    },
    *convert(chunk: Pcm16Chunk): Iterable<Pcm16Chunk> {
      // Each input spans two units of time. An output averages three units,
      // including input samples that straddle the boundary between outputs.
      const source = new DataView(
        chunk.bytes.buffer,
        chunk.bytes.byteOffset,
        chunk.bytes.byteLength,
      );
      const bytes = Buffer.alloc(Math.floor((weight + chunk.bytes.length) / 3) * 2);
      let cursor = 0;
      for (let offset = 0; offset < chunk.bytes.length; offset += 2) {
        const sample = source.getInt16(offset, true);
        if (weight < 1) {
          weight += 2;
          sum += 2 * sample;
          continue;
        }
        const used = 3 - weight;
        bytes.writeInt16LE(Math.round((sum + used * sample) / 3), cursor);
        cursor += 2;
        weight = 2 - used;
        sum = weight * sample;
      }

      for (let offset = 0; offset < bytes.length; offset += frameBytes) {
        yield { bytes: bytes.subarray(offset, offset + frameBytes), sampleRateHz: 16000 };
      }
    },
  };
}
