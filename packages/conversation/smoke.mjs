import assert from 'node:assert/strict';
import {
  createOfflineSimulation,
  elapsedDurationMs,
  InMemoryCallHistoryRepository,
  startSimulatedCustomerSession,
} from '@vendrill/conversation';

assert.equal(elapsedDurationMs(1_000, 2_250), 1_250);
assert.throws(() => elapsedDurationMs(2_250, 1_000), {
  name: 'RangeError',
  message: 'End precedes start',
});

const start = startSimulatedCustomerSession();
const { session: receptive } = start.apply({ type: 'present-value' });
const agreement = receptive.apply({ type: 'request-appointment' });
assert.equal(agreement.event, 'appointment-agreed');
assert.equal(agreement.session.apply({ type: 'record-appointment' }).event, 'appointment-recorded');

const simulation = createOfflineSimulation(new InMemoryCallHistoryRepository());
const result = simulation.run({
  id: 'synthetic-smoke',
  greeting: 'Hola, clínica veterinaria.',
  steps: [],
  closeReason: 'transport-local',
});
assert.equal(result.status, 'recorded');
assert.equal(result.sector, 'veterinarias');
assert.equal(simulation.get('synthetic-smoke').outcome, 'none');
