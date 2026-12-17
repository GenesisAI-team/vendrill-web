import type { CallHistoryRepository, CallSessionDetail } from '../application/call-history.js';

export class InMemoryCallHistoryRepository implements CallHistoryRepository {
  readonly #sessions = new Map<string, CallSessionDetail>();

  get(id: string): CallSessionDetail | undefined {
    return this.#sessions.get(id);
  }

  save(detail: CallSessionDetail): void {
    this.#sessions.set(detail.id, detail);
  }
}
