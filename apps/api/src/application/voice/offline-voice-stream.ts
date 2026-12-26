import type { Pcm16Chunk, VoiceSession } from './realtime-voice.js';
import type { OfflineVoiceCallEvent } from './offline-voice-call.js';

export const maxTurnChunks = 256;
export const maxTurnBytes = 128 * 1024;

export type OfflineVoiceStreamEvent = OfflineVoiceCallEvent | { readonly type: 'ready' };

export function createOfflineVoiceStream(
  session: VoiceSession,
  deliver: (event: OfflineVoiceStreamEvent) => Promise<void>,
) {
  let phase: 'opening' | 'idle' | 'input' | 'output' | 'interrupted' | 'closed' = 'opening';
  let inputBytes = 0;
  let inputChunks = 0;
  let outputBytes = 0;
  let outputChunks = 0;
  let interruption: Promise<void> | undefined;

  function requireAccepted(accepted: boolean) {
    if (!accepted) throw new Error('Voice session rejected an operation');
  }

  function startTurn() {
    if (phase !== 'idle') return false;
    requireAccepted(session.startTurn());
    inputBytes = inputChunks = outputBytes = outputChunks = 0;
    phase = 'input';
    return true;
  }

  function sendAudio(chunk: Pcm16Chunk) {
    if (phase !== 'input') return false;
    const nextBytes = inputBytes + chunk.bytes.length;
    if (nextBytes > maxTurnBytes || inputChunks >= maxTurnChunks) return false;
    requireAccepted(session.sendAudio(chunk));
    inputBytes = nextBytes;
    inputChunks++;
    return true;
  }

  function endTurn() {
    if (phase !== 'input') return false;
    requireAccepted(session.endTurn());
    phase = 'output';
    return true;
  }

  function notifyInterruption() {
    phase = 'interrupted';
    interruption = deliver({ type: 'interrupted' });
    return interruption;
  }

  async function interrupt() {
    if (phase === 'input') endTurn();
    if (phase !== 'output') return false;
    await notifyInterruption();
    return true;
  }

  async function run() {
    for await (const event of session.events) {
      if (event.type === 'ready' && phase === 'opening') {
        phase = 'idle';
        await deliver(event);
        continue;
      }
      if (phase !== 'output' && phase !== 'interrupted') break;

      switch (event.type) {
        case 'audio':
          outputBytes += event.chunk.bytes.length;
          outputChunks++;
          if (outputBytes > maxTurnBytes || outputChunks > maxTurnChunks) {
            throw new RangeError('Voice session exceeded the output limit');
          }
          if (phase === 'output') await deliver(event);
          continue;
        case 'interrupted':
          if (phase === 'output') await notifyInterruption();
          continue;
        case 'turn-complete':
          // Wait for a client interruption already enqueued on the transport.
          if (interruption) {
            await interruption;
            if (isClosed()) return;
            interruption = undefined;
          }
          phase = 'idle';
          await deliver(event);
          continue;
        default:
          throw new Error('Unexpected voice session event');
      }
    }
    if (!isClosed()) throw new Error('Voice session ended before hang-up');
  }

  function isClosed() {
    return phase === 'closed';
  }

  function close() {
    if (isClosed()) return;
    phase = 'closed';
    session.close();
  }

  return { startTurn, sendAudio, endTurn, interrupt, run, close };
}
