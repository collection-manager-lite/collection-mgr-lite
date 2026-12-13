ALTER TYPE "public"."lookup_list" ADD VALUE 'hazard';--> statement-breakpoint
ALTER TABLE "lookup" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "hazard_ids" integer[] DEFAULT '{}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "hazard_note" text;--> statement-breakpoint
CREATE INDEX "object_hazards_idx" ON "object" USING gin ("hazard_ids");