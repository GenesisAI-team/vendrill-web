import { expect, it } from 'vitest';
import { elapsedDurationMs } from '../src/domain/elapsed-duration.ts';

const max = Number.MAX_SAFE_INTEGER;

it.each([
  [1_250, 3_510, 2_260],
  [0, 0, 0],
  [42, 42, 0],
  [0, max, max],
  [max - 1, max, 1],
  [max, max, 0],
  [0, -0, 0],
])('duration from %s to %s is %s ms', (start, end, expected) => {
  expect(elapsedDurationMs(start, end)).toBe(expected);
});

it.each([-1, 0.5, NaN, Infinity, -Infinity, max + 1, '0', null, undefined, false, 0n, {}])(
  'rejects invalid timestamp %s in either position',
  (invalid) => {
    // Exercise JavaScript callers that bypass the static number contract.
    const value = invalid as number;
    expect(() => elapsedDurationMs(value, max)).toThrow('Invalid timestamp');
    expect(() => elapsedDurationMs(0, value)).toThrow('Invalid timestamp');
  },
);

it('rejects an end before the start', () => {
  expect(() => elapsedDurationMs(max, max - 1)).toThrow('End precedes start');
});
