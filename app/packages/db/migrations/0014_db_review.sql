CREATE INDEX "object_no_image_idx" ON "object" USING btree ("status") WHERE NOT "object"."has_primary_image";--> statement-breakpoint
CREATE INDEX "object_missing_core_idx" ON "object" USING btree ("status") WHERE "object"."object_type_id" IS NULL OR "object"."description" IS NULL OR "object"."description" = '';--> statement-breakpoint
CREATE INDEX "object_entry_queue_idx" ON "object" USING btree ("entry_date","id") WHERE "object"."status" IN ('received', 'under_review');--> statement-breakpoint
CREATE INDEX "object_exited_idx" ON "object" USING btree ("exited_at","id") WHERE "object"."status" = 'exited';--> statement-breakpoint
CREATE INDEX "object_exit_progress_idx" ON "object" USING btree ("exit_date","exit_started_at") WHERE "object"."exit_started_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "object_title_sort_idx" ON "object" USING btree (lower("title"),"id");--> statement-breakpoint
CREATE INDEX "object_type_idx" ON "object" USING btree ("object_type_id");--> statement-breakpoint
CREATE INDEX "object_materials_idx" ON "object" USING gin ("material_ids");--> statement-breakpoint
-- Covering index for the dashboard's single pass: every column it counts by, so the counts
-- are read from this narrow index instead of the whole (wide) object table. Drizzle cannot
-- declare INCLUDE, so it lives here; see plans/data-model.md.
CREATE INDEX IF NOT EXISTS "object_dashboard_idx" ON "object" USING btree ("status","decision","visibility","has_primary_image","entry_date","accessioned_at","current_location_id") INCLUDE ("id");--> statement-breakpoint
-- Leave room on each page so updates that change no indexed column stay on the page (HOT),
-- and vacuum and analyze busy tables sooner than the 20% default.
ALTER TABLE "object" SET (fillfactor = 90, autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);--> statement-breakpoint
ALTER TABLE "media" SET (fillfactor = 90, autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);--> statement-breakpoint
ALTER TABLE "audit_log" SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);
