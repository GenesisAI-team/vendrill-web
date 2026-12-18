import { describe, expect, it, vi } from 'vitest';
import {
  createOfflineSimulation,
  InMemoryCallHistoryRepository,
  type OfflineSimulationInput,
  type OfflineSimulationStep,
  type SimulatedCustomerAction,
} from '../src/index.js';

function step(
  id: string,
  startMs: number,
  type?: SimulatedCustomerAction['type'],
): OfflineSimulationStep {
  const turn = {
    id,
    speaker: 'salesperson' as const,
    startMs,
    endMs: startMs + 5,
    status: 'completed' as const,
  };
  return type === undefined ? { turn } : { turn, action: { type } };
}

function input(steps: readonly OfflineSimulationStep[] = []): OfflineSimulationInput {
  return {
    id: 'synthetic-call',
    greeting: 'Buenos días, clínica veterinaria.',
    steps,
    closeReason: 'transport-local',
  };
}

function setup() {
  const repository = new InMemoryCallHistoryRepository();
  return { repository, simulation: createOfflineSimulation(repository) };
}

describe('offline simulation public contract', () => {
  it('resolves a known sector and records one appointment with stable history and turn order', () => {
    const { repository, simulation } = setup();
    const presentation = step('value', 20, 'present-value');
    const agreement = step('agreement', 10, 'request-appointment');
    const booking = step('booking', 20, 'record-appointment');
    const retryAsNewTurn = step('booking-again', 30, 'record-appointment');
    const call = input([presentation, agreement, booking, { ...booking }, retryAsNewTurn]);

    const expected = {
      id: call.id,
      status: 'closed',
      closeReason: 'transport-local',
      outcome: 'appointment-recorded',
      turns: [agreement.turn, presentation.turn, booking.turn, retryAsNewTurn.turn],
    };
    expect(simulation.run(call)).toEqual({
      status: 'recorded',
      sector: 'veterinarias',
      detail: expected,
    });
    expect(simulation.run(call)).toEqual({ status: 'duplicate' });
    expect(createOfflineSimulation(repository).get(call.id)).toEqual(expected);
  });

  it('uses the generic sector and closes without an appointment after definitive refusal', () => {
    const { simulation } = setup();
    const prematureRequest = step('request', 0, 'request-appointment');
    const attemptedBooking = step('booking', 5, 'record-appointment');
    const hangUp = step('end', 10, 'hang-up');
    const call = { ...input([prematureRequest, attemptedBooking, hangUp]), greeting: 'Hola.' };

    expect(simulation.run(call)).toEqual({
      status: 'recorded',
      sector: 'generico',
      detail: {
        id: call.id,
        status: 'closed',
        closeReason: 'customer-refusal',
        outcome: 'refused',
        turns: [prematureRequest.turn, attemptedBooking.turn, hangUp.turn],
      },
    });
  });

  it('preserves an agreement without recording an appointment and retains unsuccessful turns', () => {
    const { simulation } = setup();
    const presentation = step('value', 0, 'present-value');
    const agreement = step('agreement', 5, 'request-appointment');
    const interrupted = {
      ...step('interrupted', 10, 'record-appointment'),
      turn: { ...step('interrupted', 10).turn, status: 'interrupted' as const },
    };
    const failed = {
      ...step('failed', 15, 'record-appointment'),
      turn: { ...step('failed', 15).turn, status: 'failed' as const },
    };
    const transcript = step('transcript', 20);
    const call = {
      ...input([presentation, agreement, interrupted, failed, transcript, { ...transcript }]),
      closeReason: 'interrupted' as const,
    };

    expect(simulation.run(call)).toMatchObject({
      detail: {
        outcome: 'appointment-agreed',
        closeReason: 'interrupted',
        turns: [presentation.turn, agreement.turn, interrupted.turn, failed.turn, transcript.turn],
      },
    });
  });

  it('replays an identical turn without spending patience twice', () => {
    const { simulation } = setup();
    const pitch = step('pitch', 0, 'continue-pitch');
    const result = simulation.run(
      input([
        pitch,
        { ...pitch },
        step('value', 5, 'present-value'),
        step('agreement', 10, 'request-appointment'),
      ]),
    );
    expect(result).toMatchObject({
      detail: {
        outcome: 'appointment-agreed',
        closeReason: 'transport-local',
        turns: [pitch.turn, { id: 'value' }, { id: 'agreement' }],
      },
    });
  });

  it('closes for exhausted patience and preserves no appointment', () => {
    const { simulation } = setup();
    const result = simulation.run(
      input([
        step('first-pitch', 0, 'continue-pitch'),
        step('second-pitch', 5, 'continue-pitch'),
        step('hang-up', 10, 'hang-up'),
      ]),
    );
    expect(result).toMatchObject({ detail: { outcome: 'none', closeReason: 'customer-patience' } });
  });

  it('does not record a completed booking turn before an explicit agreement', () => {
    const { simulation } = setup();
    const booking = step('booking', 0, 'record-appointment');
    expect(simulation.run(input([booking]))).toMatchObject({
      detail: { outcome: 'none', closeReason: 'transport-local', turns: [booking.turn] },
    });
  });

  it('keeps the session absent after conflicting replays or invalid input and accepts a corrected retry', () => {
    const { simulation } = setup();
    const start = step('value', 0, 'present-value');
    const call = input([start]);
    expect(simulation.get(call.id)).toBeUndefined();
    expect(() => simulation.run(input([start, step('value', 5, 'present-value')]))).toThrow(
      RangeError,
    );
    expect(() => simulation.run(input([start, step('value', 0)]))).toThrow(
      new RangeError('Conflicting simulation turn: value'),
    );
    expect(() => simulation.run(input([start, step('invalid', -1)]))).toThrow(RangeError);
    expect(() => simulation.run(input([start, step(' ', 5)]))).toThrow(RangeError);
    expect(() => simulation.run({ ...call, id: ' ' })).toThrow(RangeError);
    expect(simulation.get(call.id)).toBeUndefined();
    expect(simulation.run(call)).toMatchObject({
      status: 'recorded',
      detail: { turns: [start.turn] },
    });
  });

  it('propagates a repository failure and retries with one complete snapshot', () => {
    const { repository, simulation } = setup();
    const save = vi.spyOn(repository, 'save').mockImplementationOnce(() => {
      throw new Error('Synthetic repository failure');
    });
    const call = input([
      step('value', 0, 'present-value'),
      step('agreement', 5, 'request-appointment'),
    ]);
    expect(() => simulation.run(call)).toThrow('Synthetic repository failure');
    expect(simulation.get(call.id)).toBeUndefined();
    expect(simulation.run(call)).toMatchObject({ status: 'recorded' });
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'closed',
        outcome: 'appointment-agreed',
        turns: call.steps.map(({ turn }) => turn),
      }),
    );
  });
});
