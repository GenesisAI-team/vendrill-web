export interface SimulatedCustomerAction {
  readonly type:
    'present-value' | 'continue-pitch' | 'request-appointment' | 'record-appointment' | 'hang-up';
}

export type SimulatedCustomerEvent =
  | 'value-presented'
  | 'patience-spent'
  | 'patience-exhausted'
  | 'appointment-agreed'
  | 'appointment-refused'
  | 'appointment-recorded'
  | 'customer-hung-up';

export type SimulatedCustomerState = Readonly<
  | { phase: 'open'; patienceRemaining: number; valuePresented: boolean }
  | { phase: 'agreed' }
  | { phase: 'booked' }
  | { phase: 'refused' }
  | { phase: 'exhausted' }
  | { phase: 'hung-up'; reason: 'refusal' | 'patience' }
>;

export interface SimulatedCustomerSession {
  readonly prospect: Readonly<{ name: string; sector: string }>;
  readonly state: SimulatedCustomerState;
  apply(action: SimulatedCustomerAction): SimulatedCustomerTransition;
}

export type SimulatedCustomerTransition = Readonly<{
  session: SimulatedCustomerSession;
  event: SimulatedCustomerEvent | null;
}>;

const prospect = Object.freeze({ name: 'Noa Miral', sector: 'fictional stationery shop' });

export function startSimulatedCustomerSession(): SimulatedCustomerSession {
  return createSession({ phase: 'open', patienceRemaining: 2, valuePresented: false });
}

function createSession(state: SimulatedCustomerState): SimulatedCustomerSession {
  const session: SimulatedCustomerSession = Object.freeze({
    prospect,
    state: Object.freeze(state),
    apply(action: SimulatedCustomerAction): SimulatedCustomerTransition {
      switch (action?.type) {
        case 'present-value':
          if (state.phase === 'open' && !state.valuePresented) {
            return advance({ ...state, valuePresented: true }, 'value-presented');
          }
          break;
        case 'continue-pitch':
          if (state.phase === 'open') {
            const patienceRemaining = state.patienceRemaining - 1;
            return patienceRemaining === 0
              ? advance({ phase: 'exhausted' }, 'patience-exhausted')
              : advance({ ...state, patienceRemaining }, 'patience-spent');
          }
          break;
        case 'request-appointment':
          if (state.phase === 'open') {
            return state.valuePresented
              ? advance({ phase: 'agreed' }, 'appointment-agreed')
              : advance({ phase: 'refused' }, 'appointment-refused');
          }
          break;
        case 'record-appointment':
          if (state.phase === 'agreed') {
            return advance({ phase: 'booked' }, 'appointment-recorded');
          }
          break;
        case 'hang-up':
          if (state.phase === 'refused' || state.phase === 'exhausted') {
            const reason = state.phase === 'refused' ? 'refusal' : 'patience';
            return advance({ phase: 'hung-up', reason }, 'customer-hung-up');
          }
          break;
      }

      return { session, event: null };
    },
  });
  return session;
}

function advance(
  state: SimulatedCustomerState,
  event: SimulatedCustomerEvent,
): SimulatedCustomerTransition {
  return { session: createSession(state), event };
}
