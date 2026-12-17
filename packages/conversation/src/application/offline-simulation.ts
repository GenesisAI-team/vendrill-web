import { resolveBusinessSector, type BusinessSectorResolution } from '../domain/business-sector.js';
import {
  startSimulatedCustomerSession,
  type SimulatedCustomerAction,
} from '../domain/simulated-customer.js';
import {
  createCallHistory,
  type CallCloseReason,
  type CallHistoryRepository,
  type CallSessionDetail,
  type CallTurn,
} from './call-history.js';

export interface OfflineSimulationStep {
  readonly turn: CallTurn;
  readonly action?: SimulatedCustomerAction;
}

export interface OfflineSimulationInput {
  readonly id: string;
  readonly greeting: string;
  readonly steps: readonly OfflineSimulationStep[];
  readonly closeReason: Exclude<CallCloseReason, 'customer-refusal' | 'customer-patience'>;
}

export type OfflineSimulationResult =
  | Readonly<{ status: 'duplicate' }>
  | Readonly<{ status: 'recorded'; sector: BusinessSectorResolution; detail: CallSessionDetail }>;

export interface OfflineSimulation {
  run(input: OfflineSimulationInput): OfflineSimulationResult;
  get(id: string): CallSessionDetail | undefined;
}

const customerCloseReasons = {
  refusal: 'customer-refusal',
  patience: 'customer-patience',
} as const;

export function createOfflineSimulation(repository: CallHistoryRepository): OfflineSimulation {
  return {
    run({ id, greeting, steps, closeReason }) {
      if (repository.get(id)) return { status: 'duplicate' };

      const scenario = {
        sector: resolveBusinessSector(greeting),
        customer: startSimulatedCustomerSession(),
      };

      // The empty staging history always initializes the snapshot in start().
      let snapshot!: CallSessionDetail;
      const history = createCallHistory({
        get: () => snapshot,
        save: (detail) => {
          snapshot = detail;
        },
      });
      history.start(id);
      const actionTypes = new Map<string, SimulatedCustomerAction['type'] | undefined>();

      for (const { turn, action } of steps) {
        const write = history.registerTurn(id, turn);
        if (
          write === 'conflict' ||
          (write === 'duplicate' && actionTypes.get(turn.id) !== action?.type)
        ) {
          throw new RangeError(`Conflicting simulation turn: ${turn.id}`);
        }
        if (write === 'duplicate') continue;

        actionTypes.set(turn.id, action?.type);
        if (!action || turn.status !== 'completed') continue;

        const { session, event } = scenario.customer.apply(action);
        scenario.customer = session;
        switch (event) {
          case 'appointment-agreed':
          case 'appointment-recorded':
          case 'appointment-refused':
            history.recordCommercialEvent(id, event);
            break;
        }
      }

      const { state } = scenario.customer;
      const reason = state.phase === 'hung-up' ? customerCloseReasons[state.reason] : closeReason;
      history.close(id, reason);
      repository.save(snapshot);

      return { status: 'recorded', sector: scenario.sector, detail: snapshot };
    },
    get: (id) => repository.get(id),
  };
}
