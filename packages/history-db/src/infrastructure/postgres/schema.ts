import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  pgPolicy,
  pgSchema,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

export const callHistory = pgSchema('call_history');

export const sessionStatus = callHistory.enum('session_status', ['open', 'closed']);
export const callOutcome = callHistory.enum('call_outcome', [
  'none',
  'appointment-agreed',
  'appointment-recorded',
  'refused',
]);
export const closeReason = callHistory.enum('close_reason', [
  'customer-refusal',
  'customer-patience',
  'transport-local',
  'transport-remote',
  'transport-error',
  'interrupted',
]);
export const turnSpeaker = callHistory.enum('turn_speaker', ['salesperson', 'customer']);
export const turnStatus = callHistory.enum('turn_status', ['completed', 'interrupted', 'failed']);
export const eventKind = callHistory.enum('event_kind', [
  'call-started',
  'value-presented',
  'patience-spent',
  'patience-exhausted',
  'appointment-agreed',
  'appointment-refused',
  'appointment-recorded',
  'customer-hung-up',
  'call-closed',
]);

function traineeScope(owner: AnyPgColumn) {
  const ownsRow = sql`${owner} = nullif(current_setting('vendrill.trainee_id', true), '')::uuid`;
  return pgPolicy('trainee_scope', {
    for: 'all',
    to: 'public',
    using: ownsRow,
    withCheck: ownsRow,
  });
}

export const trainees = callHistory
  .table(
    'trainees',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [traineeScope(table.id)],
  )
  .enableRLS();

export const callSessions = callHistory
  .table(
    'call_sessions',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      traineeId: uuid('trainee_id')
        .notNull()
        .references(() => trainees.id, { onDelete: 'restrict' }),
      startKey: varchar('start_key', { length: 200 }).notNull(),
      status: sessionStatus('status').notNull().default('open'),
      outcome: callOutcome('outcome').notNull().default('none'),
      sector: varchar('sector', { length: 200 }),
      startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
      closedAt: timestamp('closed_at', { withTimezone: true }),
      closeReason: closeReason('close_reason'),
      closeKey: varchar('close_key', { length: 200 }),
    },
    (table) => [
      traineeScope(table.traineeId),
      unique('call_sessions_trainee_start_key').on(table.traineeId, table.startKey),
      unique('call_sessions_trainee_id_id').on(table.traineeId, table.id),
      index('call_sessions_trainee_started_idx').on(
        table.traineeId,
        table.startedAt.desc(),
        table.id,
      ),
      check('call_sessions_start_key_content', sql`${table.startKey} ~ '[^[:space:]]'`),
      check('call_sessions_sector_content', sql`${table.sector} ~ '[^[:space:]]'`),
      check(
        'call_sessions_close_state',
        sql`(${table.status} = 'open' AND ${table.closedAt} IS NULL AND ${table.closeReason} IS NULL AND ${table.closeKey} IS NULL)
        OR (${table.status} = 'closed' AND ${table.closedAt} IS NOT NULL AND ${table.closedAt} >= ${table.startedAt}
          AND ${table.closeReason} IS NOT NULL AND ${table.closeKey} IS NOT NULL AND ${table.closeKey} ~ '[^[:space:]]')`,
      ),
    ],
  )
  .enableRLS();

export const callTurns = callHistory
  .table(
    'call_turns',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      traineeId: uuid('trainee_id').notNull(),
      sessionId: uuid('session_id').notNull(),
      turnKey: varchar('turn_key', { length: 200 }).notNull(),
      position: integer('position').notNull(),
      speaker: turnSpeaker('speaker').notNull(),
      status: turnStatus('status').notNull(),
      startMs: bigint('start_ms', { mode: 'number' }).notNull(),
      endMs: bigint('end_ms', { mode: 'number' }).notNull(),
      text: text('text'),
    },
    (table) => [
      traineeScope(table.traineeId),
      foreignKey({
        name: 'call_turns_session_owner_fk',
        columns: [table.traineeId, table.sessionId],
        foreignColumns: [callSessions.traineeId, callSessions.id],
      }).onDelete('restrict'),
      unique('call_turns_session_turn_key').on(table.traineeId, table.sessionId, table.turnKey),
      unique('call_turns_session_position').on(table.traineeId, table.sessionId, table.position),
      index('call_turns_session_time_idx').on(
        table.traineeId,
        table.sessionId,
        table.startMs,
        table.position,
      ),
      check('call_turns_key_content', sql`${table.turnKey} ~ '[^[:space:]]'`),
      check('call_turns_positive_position', sql`${table.position} > 0`),
      check(
        'call_turns_relative_time',
        sql`${table.startMs} >= 0 AND ${table.endMs} >= ${table.startMs} AND ${table.endMs} <= 9007199254740991`,
      ),
    ],
  )
  .enableRLS();

export const callEvents = callHistory
  .table(
    'call_events',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      traineeId: uuid('trainee_id').notNull(),
      sessionId: uuid('session_id').notNull(),
      eventKey: varchar('event_key', { length: 200 }).notNull(),
      position: integer('position').notNull(),
      kind: eventKind('kind').notNull(),
      occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
      traineeScope(table.traineeId),
      foreignKey({
        name: 'call_events_session_owner_fk',
        columns: [table.traineeId, table.sessionId],
        foreignColumns: [callSessions.traineeId, callSessions.id],
      }).onDelete('restrict'),
      unique('call_events_session_event_key').on(table.traineeId, table.sessionId, table.eventKey),
      unique('call_events_session_position').on(table.traineeId, table.sessionId, table.position),
      uniqueIndex('call_events_session_single_event')
        .on(table.traineeId, table.sessionId, table.kind)
        .where(sql`${table.kind} IN ('call-started', 'call-closed', 'appointment-recorded')`),
      check('call_events_key_content', sql`${table.eventKey} ~ '[^[:space:]]'`),
      check('call_events_positive_position', sql`${table.position} > 0`),
    ],
  )
  .enableRLS();
