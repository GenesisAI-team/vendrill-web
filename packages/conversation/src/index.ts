export { elapsedDurationMs } from './domain/elapsed-duration.js';
export { createCustomerScenario } from './domain/customer-scenario.js';
export type { CustomerScenario, CustomerScenarioInput } from './domain/customer-scenario.js';
export { startSimulatedCustomerSession } from './domain/simulated-customer.js';
export type {
  SimulatedCustomerAction,
  SimulatedCustomerEvent,
  SimulatedCustomerSession,
  SimulatedCustomerState,
  SimulatedCustomerTransition,
} from './domain/simulated-customer.js';

export { createCallHistory } from './application/call-history.js';
export type {
  CallCloseReason,
  CallHistory,
  CallHistoryRepository,
  CallHistoryWrite,
  CallOutcome,
  CallSessionDetail,
  CallTurn,
  CommercialEvent,
} from './application/call-history.js';
export { InMemoryCallHistoryRepository } from './infrastructure/in-memory-call-history-repository.js';

export { createOfflineSimulation } from './application/offline-simulation.js';
export type {
  OfflineSimulation,
  OfflineSimulationInput,
  OfflineSimulationResult,
  OfflineSimulationStep,
} from './application/offline-simulation.js';
