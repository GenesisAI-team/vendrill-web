import assert from 'node:assert/strict';
import { elapsedDurationMs } from '@vendrill/conversation';

assert.equal(elapsedDurationMs(1_000, 2_250), 1_250);
assert.throws(() => elapsedDurationMs(2_250, 1_000), {
  name: 'RangeError',
  message: 'End precedes start',
});
