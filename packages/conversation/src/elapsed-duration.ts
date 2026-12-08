function validateTimestamp(timestampMs: number): void {
  if (!Number.isSafeInteger(timestampMs) || timestampMs < 0) {
    throw new RangeError('Invalid timestamp');
  }
}

export function elapsedDurationMs(startMs: number, endMs: number): number {
  validateTimestamp(startMs);
  validateTimestamp(endMs);
  if (endMs < startMs) {
    throw new RangeError('End precedes start');
  }
  return endMs === startMs ? 0 : endMs - startMs;
}
