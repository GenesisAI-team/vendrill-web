import { strictEqual } from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import {
  createCallHistory,
  InMemoryCallHistoryRepository,
  startSimulatedCustomerSession,
  type CallHistoryRepository,
  type CallTurn,
  type SimulatedCustomerAction,
} from '../src/index.js';

const firstTurn = {
  id: 'turn-1',
  speaker: 'salesperson',
  startMs: 0,
  endMs: 10,
  status: 'completed',
} as const satisfies CallTurn;

function observe(...actions: SimulatedCustomerAction['type'][]) {
  let customer = startSimulatedCustomerSession();
  return actions.map((type) => {
    const transition = customer.apply({ type });
    customer = transition.session;
    return transition.event;
  });
}

function contract(makeRepository: () => CallHistoryRepository) {
  const callId = 'call-fictional';
  const makeHistory = () => createCallHistory(makeRepository());

  it('creates once and retrieves ordered turns isolated from other sessions', () => {
    const repository = makeRepository();
    const history = createCallHistory(repository);
    const reopened = createCallHistory(repository);
    const customerTurn = {
      id: 'turn-2',
      speaker: 'customer',
      startMs: 12,
      endMs: 24,
      text: 'Texto sintético',
      status: 'completed',
    } as const satisfies CallTurn;

    expect(history.start(callId)).toBe('recorded');
    expect(history.registerTurn(callId, customerTurn)).toBe('recorded');
    expect(history.registerTurn(callId, firstTurn)).toBe('recorded');
    expect(history.start(callId)).toBe('duplicate');
    expect(history.start('other-call')).toBe('recorded');
    expect(history.registerTurn('other-call', firstTurn)).toBe('recorded');
    expect(reopened.get(callId)).toEqual({
      id: callId,
      status: 'open',
      outcome: 'none',
      closeReason: null,
      turns: [firstTurn, customerTurn],
    });
    expect(reopened.get('other-call')?.turns).toEqual([firstTurn]);
    expect(makeHistory().get(callId)).toBeUndefined();
  });

  it('distinguishes the agreement from the single recorded appointment', () => {
    const history = makeHistory();
    const [, agreed, recorded, repeated] = observe(
      'present-value',
      'request-appointment',
      'record-appointment',
      'record-appointment',
    );
    strictEqual(agreed, 'appointment-agreed');
    strictEqual(recorded, 'appointment-recorded');
    expect(repeated).toBeNull();

    history.start(callId);
    expect(history.recordCommercialEvent(callId, recorded)).toBe('conflict');
    expect(history.recordCommercialEvent(callId, agreed)).toBe('recorded');
    expect(history.get(callId)?.outcome).toBe('appointment-agreed');
    expect(history.recordCommercialEvent(callId, agreed)).toBe('duplicate');
    expect(history.recordCommercialEvent(callId, recorded)).toBe('recorded');
    expect(history.recordCommercialEvent(callId, recorded)).toBe('duplicate');
    expect(history.close(callId, 'transport-error')).toBe('recorded');
    expect(history.recordCommercialEvent(callId, recorded)).toBe('duplicate');
    expect(history.get(callId)).toMatchObject({
      status: 'closed',
      outcome: 'appointment-recorded',
      closeReason: 'transport-error',
    });
  });

  it('preserves a refusal and customer hangup when retried', () => {
    const history = makeHistory();
    const [refused, hungUp] = observe('request-appointment', 'hang-up');
    strictEqual(refused, 'appointment-refused');
    expect(hungUp).toBe('customer-hung-up');

    history.start(callId);
    expect(history.recordCommercialEvent(callId, refused)).toBe('recorded');
    expect(history.close(callId, 'customer-refusal')).toBe('recorded');
    expect(history.close(callId, 'customer-refusal')).toBe('duplicate');
    expect(history.close(callId, 'transport-local')).toBe('conflict');
    expect(history.recordCommercialEvent(callId, 'appointment-agreed')).toBe('closed');
    expect(history.get(callId)).toMatchObject({
      status: 'closed',
      outcome: 'refused',
      closeReason: 'customer-refusal',
    });
  });

  it('retains interrupted and failed turns across retries without claiming a sale', () => {
    const history = makeHistory();
    const interrupted = { ...firstTurn, status: 'interrupted' } as const;
    const failed = { ...firstTurn, id: 'failed-attempt', status: 'failed' } as const;
    const retry = { ...firstTurn, id: 'retry', endMs: 20 } as const;

    history.start(callId);
    expect(history.registerTurn(callId, interrupted)).toBe('recorded');
    expect(history.registerTurn(callId, { ...interrupted })).toBe('duplicate');
    expect(history.registerTurn(callId, firstTurn)).toBe('conflict');
    expect(history.registerTurn(callId, failed)).toBe('recorded');
    expect(history.registerTurn(callId, retry)).toBe('recorded');
    expect(history.close(callId, 'interrupted')).toBe('recorded');
    expect(history.registerTurn(callId, retry)).toBe('duplicate');
    expect(history.registerTurn(callId, { ...retry, id: 'late' })).toBe('closed');
    expect(history.get(callId)).toMatchObject({
      status: 'closed',
      outcome: 'none',
      closeReason: 'interrupted',
      turns: [interrupted, failed, retry],
    });
  });

  it.each([
    { speaker: 'customer' },
    { startMs: 1 },
    { endMs: 11 },
    { status: 'failed' },
    { text: 'Texto distinto' },
  ] satisfies Partial<CallTurn>[])('rejects replay with changed fields %j', (change) => {
    const history = makeHistory();
    history.start(callId);
    history.registerTurn(callId, firstTurn);

    expect(history.registerTurn(callId, { ...firstTurn, ...change })).toBe('conflict');
    expect(history.get(callId)?.turns).toEqual([firstTurn]);
  });

  it('requires a known session for writes and validates identifiers and timestamps', () => {
    const history = makeHistory();
    expect(() => history.start(' ')).toThrow(RangeError);
    expect(history.registerTurn(callId, firstTurn)).toBe('missing-session');
    expect(history.recordCommercialEvent(callId, 'appointment-agreed')).toBe('missing-session');
    expect(history.close(callId, 'transport-remote')).toBe('missing-session');

    history.start(callId);
    expect(() => history.registerTurn(callId, { ...firstTurn, id: '' })).toThrow(RangeError);
    expect(() => history.registerTurn(callId, { ...firstTurn, startMs: -1 })).toThrow(RangeError);
    expect(() => history.registerTurn(callId, { ...firstTurn, endMs: 0.5 })).toThrow(RangeError);
    expect(() => history.registerTurn(callId, { ...firstTurn, startMs: 11 })).toThrow(RangeError);
    expect(history.get(callId)?.turns).toEqual([]);
    expect(history.registerTurn(callId, { ...firstTurn, endMs: 0 })).toBe('recorded');
  });

  it('keeps an unfulfilled agreement after a failed transport closure', () => {
    const history = makeHistory();
    history.start(callId);
    history.recordCommercialEvent(callId, 'appointment-agreed');

    expect(history.close(callId, 'transport-error')).toBe('recorded');
    expect(history.recordCommercialEvent(callId, 'appointment-recorded')).toBe('closed');
    expect(history.get(callId)).toMatchObject({
      outcome: 'appointment-agreed',
      closeReason: 'transport-error',
    });
  });

  it('stores immutable snapshots of only the declared fields', () => {
    const history = makeHistory();
    history.start(callId);
    const turn = { ...firstTurn, text: 'Texto de prueba', extra: 'omitido' };
    history.registerTurn(callId, turn);
    const snapshot = history.get(callId);
    turn.text = 'Texto modificado';
    history.close(callId, 'transport-remote');

    expect(snapshot?.status).toBe('open');
    expect(snapshot?.turns).toEqual([{ ...firstTurn, text: 'Texto de prueba' }]);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot?.turns)).toBe(true);
    expect(Object.isFrozen(snapshot?.turns[0])).toBe(true);
  });
}

describe('call history repository contract with the in-memory adapter', () => {
  contract(() => new InMemoryCallHistoryRepository());
});
