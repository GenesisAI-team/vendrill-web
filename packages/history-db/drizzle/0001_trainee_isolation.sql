ALTER TABLE "call_history"."call_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_history"."call_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_history"."call_turns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_history"."trainees" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "trainee_scope" ON "call_history"."call_events" AS PERMISSIVE FOR ALL TO public USING ("call_history"."call_events"."trainee_id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid) WITH CHECK ("call_history"."call_events"."trainee_id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "trainee_scope" ON "call_history"."call_sessions" AS PERMISSIVE FOR ALL TO public USING ("call_history"."call_sessions"."trainee_id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid) WITH CHECK ("call_history"."call_sessions"."trainee_id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "trainee_scope" ON "call_history"."call_turns" AS PERMISSIVE FOR ALL TO public USING ("call_history"."call_turns"."trainee_id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid) WITH CHECK ("call_history"."call_turns"."trainee_id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "trainee_scope" ON "call_history"."trainees" AS PERMISSIVE FOR ALL TO public USING ("call_history"."trainees"."id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid) WITH CHECK ("call_history"."trainees"."id" = nullif(current_setting('vendrill.trainee_id', true), '')::uuid);--> statement-breakpoint
-- Drizzle Kit generates ENABLE and policies. PostgreSQL also needs FORCE for the table owner.
ALTER TABLE "call_history"."call_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_history"."call_sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_history"."call_turns" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "call_history"."trainees" FORCE ROW LEVEL SECURITY;
