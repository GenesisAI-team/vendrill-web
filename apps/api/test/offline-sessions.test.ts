import type { OfflineSimulationResult } from '@vendrill/conversation';
import { describe, expect, it, vi } from 'vitest';
import { createOfflineSessions } from '../src/application/offline-sessions.js';

const input = { closeReason: 'transport-local', steps: [] } as const;

describe('offline session lifecycle', () => {
  it('does not simulate at start or replace an existing session on an identifier collision', () => {
    const run = vi.fn((): OfflineSimulationResult => ({
      status: 'recorded',
      sector: 'generico',
      detail: {
        id: 'session-id',
        status: 'closed',
        closeReason: 'transport-local',
        outcome: 'none',
        turns: [],
      },
    }));
    const sessions = createOfflineSessions({ run }, () => 'session-id');

    const original = sessions.start('Saludo original.');
    expect(run).not.toHaveBeenCalled();
    expect(() => sessions.start('Otro saludo.')).toThrow('Session identifier collision');
    expect(sessions.get('session-id')).toEqual(original);
    expect(sessions.close('session-id', input).status).toBe('closed');
    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...input,
      id: 'session-id',
      greeting: 'Saludo original.',
    });
  });

  it.each([
    { status: 'duplicate' },
    {
      status: 'recorded',
      sector: 'generico',
      detail: { id: 'session-id', status: 'open', closeReason: null, outcome: 'none', turns: [] },
    },
  ] satisfies OfflineSimulationResult[])(
    'keeps the session open when the simulator returns $status without a closed snapshot',
    (result) => {
      const sessions = createOfflineSessions({ run: () => result }, () => 'session-id');
      const open = sessions.start('Saludo sintético.');
      expect(() => sessions.close(open.id, input)).toThrow(
        'Simulation did not record a closed session',
      );
      expect(sessions.get(open.id)).toEqual(open);
    },
  );

  it('preserves the original close input even if the caller mutates its request later', () => {
    const run = vi.fn((): OfflineSimulationResult => ({
      status: 'recorded',
      sector: 'generico',
      detail: {
        id: 'session-id',
        status: 'closed',
        closeReason: 'transport-local',
        outcome: 'none',
        turns: [],
      },
    }));
    const sessions = createOfflineSessions({ run }, () => 'session-id');
    const { id } = sessions.start('Saludo sintético.');
    const action = { type: 'present-value' as 'present-value' | 'hang-up' };
    const turn = {
      id: 'turn',
      speaker: 'salesperson',
      startMs: 0,
      endMs: 0,
      status: 'completed',
    } as const;
    const request = { ...input, steps: [{ turn, action }] };

    const closed = sessions.close(id, request);
    action.type = 'hang-up';
    expect(sessions.close(id, request)).toEqual({ status: 'conflict' });
    expect(
      sessions.close(id, { ...input, steps: [{ turn, action: { type: 'present-value' } }] }),
    ).toEqual(closed);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
