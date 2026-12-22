CREATE SCHEMA "call_history";
--> statement-breakpoint
CREATE TYPE "call_history"."call_outcome" AS ENUM('none', 'appointment-agreed', 'appointment-recorded', 'refused');--> statement-breakpoint
CREATE TYPE "call_history"."close_reason" AS ENUM('customer-refusal', 'customer-patience', 'transport-local', 'transport-remote', 'transport-error', 'interrupted');--> statement-breakpoint
CREATE TYPE "call_history"."event_kind" AS ENUM('call-started', 'value-presented', 'patience-spent', 'patience-exhausted', 'appointment-agreed', 'appointment-refused', 'appointment-recorded', 'customer-hung-up', 'call-closed');--> statement-breakpoint
CREATE TYPE "call_history"."session_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "call_history"."turn_speaker" AS ENUM('salesperson', 'customer');--> statement-breakpoint
CREATE TYPE "call_history"."turn_status" AS ENUM('completed', 'interrupted', 'failed');--> statement-breakpoint
CREATE TABLE "call_history"."call_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trainee_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"event_key" varchar(200) NOT NULL,
	"position" integer NOT NULL,
	"kind" "call_history"."event_kind" NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "call_events_session_event_key" UNIQUE("trainee_id","session_id","event_key"),
	CONSTRAINT "call_events_session_position" UNIQUE("trainee_id","session_id","position"),
	CONSTRAINT "call_events_key_content" CHECK ("call_history"."call_events"."event_key" ~ '[^[:space:]]'),
	CONSTRAINT "call_events_positive_position" CHECK ("call_history"."call_events"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "call_history"."call_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trainee_id" uuid NOT NULL,
	"start_key" varchar(200) NOT NULL,
	"status" "call_history"."session_status" DEFAULT 'open' NOT NULL,
	"outcome" "call_history"."call_outcome" DEFAULT 'none' NOT NULL,
	"sector" varchar(200),
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"close_reason" "call_history"."close_reason",
	"close_key" varchar(200),
	CONSTRAINT "call_sessions_trainee_start_key" UNIQUE("trainee_id","start_key"),
	CONSTRAINT "call_sessions_trainee_id_id" UNIQUE("trainee_id","id"),
	CONSTRAINT "call_sessions_start_key_content" CHECK ("call_history"."call_sessions"."start_key" ~ '[^[:space:]]'),
	CONSTRAINT "call_sessions_sector_content" CHECK ("call_history"."call_sessions"."sector" ~ '[^[:space:]]'),
	CONSTRAINT "call_sessions_close_state" CHECK (("call_history"."call_sessions"."status" = 'open' AND "call_history"."call_sessions"."closed_at" IS NULL AND "call_history"."call_sessions"."close_reason" IS NULL AND "call_history"."call_sessions"."close_key" IS NULL)
        OR ("call_history"."call_sessions"."status" = 'closed' AND "call_history"."call_sessions"."closed_at" IS NOT NULL AND "call_history"."call_sessions"."closed_at" >= "call_history"."call_sessions"."started_at"
          AND "call_history"."call_sessions"."close_reason" IS NOT NULL AND "call_history"."call_sessions"."close_key" IS NOT NULL AND "call_history"."call_sessions"."close_key" ~ '[^[:space:]]'))
);
--> statement-breakpoint
CREATE TABLE "call_history"."call_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trainee_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"turn_key" varchar(200) NOT NULL,
	"position" integer NOT NULL,
	"speaker" "call_history"."turn_speaker" NOT NULL,
	"status" "call_history"."turn_status" NOT NULL,
	"start_ms" bigint NOT NULL,
	"end_ms" bigint NOT NULL,
	"text" text,
	CONSTRAINT "call_turns_session_turn_key" UNIQUE("trainee_id","session_id","turn_key"),
	CONSTRAINT "call_turns_session_position" UNIQUE("trainee_id","session_id","position"),
	CONSTRAINT "call_turns_key_content" CHECK ("call_history"."call_turns"."turn_key" ~ '[^[:space:]]'),
	CONSTRAINT "call_turns_positive_position" CHECK ("call_history"."call_turns"."position" > 0),
	CONSTRAINT "call_turns_relative_time" CHECK ("call_history"."call_turns"."start_ms" >= 0 AND "call_history"."call_turns"."end_ms" >= "call_history"."call_turns"."start_ms" AND "call_history"."call_turns"."end_ms" <= 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "call_history"."trainees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "call_history"."call_events" ADD CONSTRAINT "call_events_session_owner_fk" FOREIGN KEY ("trainee_id","session_id") REFERENCES "call_history"."call_sessions"("trainee_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_history"."call_sessions" ADD CONSTRAINT "call_sessions_trainee_id_trainees_id_fk" FOREIGN KEY ("trainee_id") REFERENCES "call_history"."trainees"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_history"."call_turns" ADD CONSTRAINT "call_turns_session_owner_fk" FOREIGN KEY ("trainee_id","session_id") REFERENCES "call_history"."call_sessions"("trainee_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "call_events_session_single_event" ON "call_history"."call_events" USING btree ("trainee_id","session_id","kind") WHERE "call_history"."call_events"."kind" IN ('call-started', 'call-closed', 'appointment-recorded');--> statement-breakpoint
CREATE INDEX "call_sessions_trainee_started_idx" ON "call_history"."call_sessions" USING btree ("trainee_id","started_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "call_turns_session_time_idx" ON "call_history"."call_turns" USING btree ("trainee_id","session_id","start_ms","position");