import { isDeepStrictEqual } from 'node:util';
import type {
  CallSessionDetail,
  OfflineSimulation,
  OfflineSimulationInput,
  OfflineSimulationResult,
} from '@vendrill/conversation';

export type CloseSessionInput = Pick<OfflineSimulationInput, 'steps' | 'closeReason'>;

type OpenSession = Readonly<{ id: string; status: 'open' }>;

type ClosedSession = Extract<CallSessionDetail, { status: 'closed' }> &
  Readonly<{ sector: Extract<OfflineSimulationResult, { status: 'recorded' }>['sector'] }>;

type Session = OpenSession | ClosedSession;

type SessionEntry =
  | Readonly<{ status: 'open'; view: OpenSession; greeting: string }>
  | Readonly<{ status: 'closed'; view: ClosedSession; input: CloseSessionInput }>;

type CloseResult =
  | Readonly<{ status: 'closed'; session: ClosedSession }>
  | Readonly<{ status: 'missing' | 'invalid' | 'conflict' }>;

export interface OfflineSessions {
  start(greeting: string): OpenSession;
  get(id: string): Session | undefined;
  close(id: string, input: CloseSessionInput): CloseResult;
}

export function createOfflineSessions(
  simulation: Pick<OfflineSimulation, 'run'>,
  nextId: () => string,
): OfflineSessions {
  const sessions = new Map<string, SessionEntry>();

  return {
    start(greeting) {
      const id = nextId();
      if (sessions.has(id)) throw new Error('Session identifier collision');
      const view = { id, status: 'open' } as const;
      sessions.set(id, { status: 'open', view, greeting });
      return view;
    },
    get: (id) => sessions.get(id)?.view,
    close(id, input) {
      const entry = sessions.get(id);
      if (!entry) return { status: 'missing' };
      if (entry.status === 'closed') {
        return isDeepStrictEqual(entry.input, input)
          ? { status: 'closed', session: entry.view }
          : { status: 'conflict' };
      }

      const acceptedInput = structuredClone(input);
      let result: OfflineSimulationResult;
      try {
        result = simulation.run({ ...acceptedInput, id, greeting: entry.greeting });
      } catch (error) {
        if (error instanceof RangeError) return { status: 'invalid' };
        throw error;
      }

      if (result.status !== 'recorded' || result.detail.status !== 'closed') {
        throw new Error('Simulation did not record a closed session');
      }

      const view = { ...result.detail, sector: result.sector };
      sessions.set(id, { status: 'closed', view, input: acceptedInput });
      return { status: 'closed', session: view };
    },
  };
}
