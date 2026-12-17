import { elapsedDurationMs } from '../domain/elapsed-duration.js';
import type { SimulatedCustomerEvent } from '../domain/simulated-customer.js';

export interface CallTurn {
  readonly id: string;
  readonly speaker: 'salesperson' | 'customer';
  readonly startMs: number;
  readonly endMs: number;
  readonly status: 'completed' | 'interrupted' | 'failed';
  readonly text?: string;
}

export type CallOutcome = 'none' | 'appointment-agreed' | 'appointment-recorded' | 'refused';

export type CallCloseReason =
  | 'customer-refusal'
  | 'customer-patience'
  | 'transport-local'
  | 'transport-remote'
  | 'transport-error'
  | 'interrupted';

export type CallSessionDetail = Readonly<{
  id: string;
  outcome: CallOutcome;
  turns: readonly CallTurn[];
}> &
  Readonly<
    { status: 'open'; closeReason: null } | { status: 'closed'; closeReason: CallCloseReason }
  >;

export type CommercialEvent = Extract<
  SimulatedCustomerEvent,
  'appointment-agreed' | 'appointment-recorded' | 'appointment-refused'
>;

export type CallHistoryWrite = 'recorded' | 'duplicate' | 'conflict' | 'closed' | 'missing-session';

export interface CallHistoryRepository {
  get(id: string): CallSessionDetail | undefined;
  save(detail: CallSessionDetail): void;
}

export interface CallHistory {
  start(id: string): 'recorded' | 'duplicate';
  registerTurn(id: string, turn: CallTurn): CallHistoryWrite;
  recordCommercialEvent(id: string, event: CommercialEvent): CallHistoryWrite;
  close(id: string, reason: CallCloseReason): CallHistoryWrite;
  get(id: string): CallSessionDetail | undefined;
}

const commercialTransitions = {
  'appointment-agreed': { from: 'none', to: 'appointment-agreed' },
  'appointment-recorded': { from: 'appointment-agreed', to: 'appointment-recorded' },
  'appointment-refused': { from: 'none', to: 'refused' },
} as const satisfies Record<CommercialEvent, { from: CallOutcome; to: CallOutcome }>;

export function createCallHistory(repository: CallHistoryRepository): CallHistory {
  function store(detail: CallSessionDetail): 'recorded' {
    repository.save(Object.freeze(detail));
    return 'recorded';
  }

  return {
    start(id) {
      requireId(id);
      if (repository.get(id)) return 'duplicate';
      return store({
        id,
        status: 'open',
        outcome: 'none',
        closeReason: null,
        turns: Object.freeze([]),
      });
    },
    registerTurn(id, turn) {
      requireId(turn.id);
      elapsedDurationMs(turn.startMs, turn.endMs);

      const detail = repository.get(id);
      if (!detail) return 'missing-session';

      const existing = detail.turns.find((saved) => saved.id === turn.id);
      if (existing) return sameTurn(existing, turn) ? 'duplicate' : 'conflict';
      if (detail.status === 'closed') return 'closed';

      const { id: turnId, speaker, startMs, endMs, status, text } = turn;
      const snapshot: CallTurn = Object.freeze({
        id: turnId,
        speaker,
        startMs,
        endMs,
        status,
        ...(text === undefined ? {} : { text }),
      });
      const turns = [...detail.turns, snapshot].sort((left, right) => left.startMs - right.startMs);
      return store({ ...detail, turns: Object.freeze(turns) });
    },
    recordCommercialEvent(id, event) {
      const detail = repository.get(id);
      if (!detail) return 'missing-session';

      const transition = commercialTransitions[event];
      if (detail.outcome === transition.to) return 'duplicate';
      if (detail.status === 'closed') return 'closed';
      if (detail.outcome !== transition.from) return 'conflict';
      return store({ ...detail, outcome: transition.to });
    },
    close(id, reason) {
      const detail = repository.get(id);
      if (!detail) return 'missing-session';
      if (detail.status === 'closed') {
        return detail.closeReason === reason ? 'duplicate' : 'conflict';
      }
      return store({ ...detail, status: 'closed', closeReason: reason });
    },
    get: (id) => repository.get(id),
  };
}

function requireId(id: string): void {
  if (id.trim().length === 0) throw new RangeError('Empty identifier');
}

function sameTurn(saved: CallTurn, replay: CallTurn): boolean {
  return (
    saved.speaker === replay.speaker &&
    saved.startMs === replay.startMs &&
    saved.endMs === replay.endMs &&
    saved.status === replay.status &&
    saved.text === replay.text
  );
}
