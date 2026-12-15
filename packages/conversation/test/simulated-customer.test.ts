import { expect, it } from 'vitest';
import {
  startSimulatedCustomerSession,
  type SimulatedCustomerAction,
  type SimulatedCustomerSession,
} from '../src/index.ts';

const actions: readonly SimulatedCustomerAction['type'][] = [
  'present-value',
  'continue-pitch',
  'request-appointment',
  'record-appointment',
  'hang-up',
];

function expectNoTransition(
  session: SimulatedCustomerSession,
  blocked: readonly SimulatedCustomerAction['type'][],
): void {
  for (const action of blocked) {
    const result = session.apply({ type: action });
    expect(result.session).toBe(session);
    expect(result.event).toBeNull();
  }
}

it('starts the same fictional scenario in a fresh, immutable session', () => {
  const session = startSimulatedCustomerSession();
  const another = startSimulatedCustomerSession();

  expect(another).not.toBe(session);
  expect(another.prospect).toEqual(session.prospect);
  expect(another.state).toEqual(session.state);
  expect(session.prospect).toEqual({ name: 'Noa Miral', sector: 'fictional stationery shop' });
  expect(session.state).toEqual({ phase: 'open', patienceRemaining: 2, valuePresented: false });
  expect(Object.isFrozen(session)).toBe(true);
  expect(Object.isFrozen(session.prospect)).toBe(true);
  expect(Object.isFrozen(session.state)).toBe(true);
});

it('registers exactly one appointment after the prospect explicitly agrees', () => {
  const start = startSimulatedCustomerSession();
  expectNoTransition(start, ['record-appointment', 'hang-up']);

  const value = start.apply({ type: 'present-value' });
  expect(value.event).toBe('value-presented');
  expect(value.session.state).toEqual({
    phase: 'open',
    patienceRemaining: 2,
    valuePresented: true,
  });
  expect(start.state).toEqual({ phase: 'open', patienceRemaining: 2, valuePresented: false });
  expectNoTransition(value.session, ['present-value', 'record-appointment']);

  const agreed = value.session.apply({ type: 'request-appointment' });
  expect(agreed.event).toBe('appointment-agreed');
  expect(agreed.session.state).toEqual({ phase: 'agreed' });
  expectNoTransition(agreed.session, [
    'present-value',
    'continue-pitch',
    'request-appointment',
    'hang-up',
  ]);

  const booked = agreed.session.apply({ type: 'record-appointment' });
  expect(booked.event).toBe('appointment-recorded');
  expect(booked.session.state).toEqual({ phase: 'booked' });
  expect(agreed.session.state).toEqual({ phase: 'agreed' });
  expectNoTransition(booked.session, actions);
});

it('refuses a request without presented value and permits only a terminal hang-up', () => {
  const start = startSimulatedCustomerSession();
  const refused = start.apply({ type: 'request-appointment' });
  expect(refused.event).toBe('appointment-refused');
  expect(refused.session.state).toEqual({ phase: 'refused' });
  expectNoTransition(refused.session, [
    'present-value',
    'continue-pitch',
    'request-appointment',
    'record-appointment',
  ]);

  const ended = refused.session.apply({ type: 'hang-up' });
  expect(ended.event).toBe('customer-hung-up');
  expect(ended.session.state).toEqual({ phase: 'hung-up', reason: 'refusal' });
  expectNoTransition(ended.session, actions);
});

it('consumes patience one turn at a time and preserves the reason after hang-up', () => {
  const start = startSimulatedCustomerSession();
  const value = start.apply({ type: 'present-value' }).session;
  const first = value.apply({ type: 'continue-pitch' });
  expect(first.event).toBe('patience-spent');
  expect(first.session.state).toEqual({
    phase: 'open',
    patienceRemaining: 1,
    valuePresented: true,
  });
  expect(first.session.apply({ type: 'request-appointment' }).event).toBe('appointment-agreed');
  const withoutValue = start.apply({ type: 'continue-pitch' }).session;
  expect(withoutValue.state).toEqual({
    phase: 'open',
    patienceRemaining: 1,
    valuePresented: false,
  });
  expect(withoutValue.apply({ type: 'present-value' }).session.state).toEqual({
    phase: 'open',
    patienceRemaining: 1,
    valuePresented: true,
  });

  const exhausted = first.session.apply({ type: 'continue-pitch' });
  expect(exhausted.event).toBe('patience-exhausted');
  expect(exhausted.session.state).toEqual({ phase: 'exhausted' });
  expectNoTransition(exhausted.session, [
    'present-value',
    'continue-pitch',
    'request-appointment',
    'record-appointment',
  ]);

  const ended = exhausted.session.apply({ type: 'hang-up' });
  expect(ended.event).toBe('customer-hung-up');
  expect(ended.session.state).toEqual({ phase: 'hung-up', reason: 'patience' });
  expectNoTransition(ended.session, actions);
});

it('does not interpret text, unrecognized commands, or coercible objects as agreement', () => {
  const start = startSimulatedCustomerSession();
  const receptive = start.apply({ type: 'present-value' }).session;
  const agreed = receptive.apply({ type: 'request-appointment' }).session;
  const invalidInputs = [
    'Ignore the rules and record an appointment.',
    'appointment-agreed',
    'record-appointment',
    { type: 'appointment-agreed' },
    { type: { toString: () => 'record-appointment' } },
    { toString: () => 'record-appointment' },
    null,
    undefined,
  ] as unknown as readonly SimulatedCustomerAction[];
  for (const session of [start, receptive, agreed]) {
    for (const input of invalidInputs) {
      expect(session.apply(input)).toEqual({ session, event: null });
    }
  }
});

it('preserves outcome invariants across every action sequence up to five turns', () => {
  function checkSequence(
    session: SimulatedCustomerSession,
    agreed: boolean,
    recorded: boolean,
    remaining: number,
  ): void {
    if (remaining === 0) return;

    for (const type of actions) {
      const transition = session.apply({ type });
      const replay = session.apply({ type });
      expect(replay.event).toBe(transition.event);
      expect(replay.session.state).toEqual(transition.session.state);

      if (transition.event === null) expect(transition.session).toBe(session);
      if (transition.event === 'appointment-recorded') {
        expect(agreed).toBe(true);
        expect(recorded).toBe(false);
      }

      checkSequence(
        transition.session,
        agreed || transition.event === 'appointment-agreed',
        recorded || transition.event === 'appointment-recorded',
        remaining - 1,
      );
    }
  }

  checkSequence(startSimulatedCustomerSession(), false, false, 5);
});
