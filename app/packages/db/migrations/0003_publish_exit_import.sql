CREATE TYPE "public"."import_status" AS ENUM('checked', 'running', 'imported', 'failed', 'undone');--> statement-breakpoint
CREATE TYPE "public"."site_build_status" AS ENUM('queued', 'running', 'succeeded', 'failed');--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'exit_start';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'exit_cancel';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'exit_reverse';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'import';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'import_undo';--> statement-breakpoint
CREATE TABLE "import_batch" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "import_batch_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"status" "import_status" DEFAULT 'checked' NOT NULL,
	"filename" text NOT NULL,
	"mode" text NOT NULL,
	"row_count" integer DEFAULT 0 NOT NULL,
	"imported_count" integer DEFAULT 0 NOT NULL,
	"mapping" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rows" jsonb,
	"error" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"imported_at" timestamp with time zone,
	"undone_at" timestamp with time zone,
	"undone_by" text
);
--> statement-breakpoint
CREATE TABLE "site_build" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "site_build_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"status" "site_build_status" DEFAULT 'queued' NOT NULL,
	"trigger" text DEFAULT 'manual' NOT NULL,
	"folder" text,
	"started_by" text,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"object_count" integer,
	"image_count" integer,
	"page_count" integer,
	"size_bytes" bigint,
	"error" text,
	"log" text
);
--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_started_by" text;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_reason_id" integer;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_party_id" integer;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_date" date;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_authorised_by" text;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exit_note" text;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "exited_by" text;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "status_before_exit" "object_status";--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "import_batch_id" integer;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_undone_by_user_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_build" ADD CONSTRAINT "site_build_started_by_user_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_build_queued_idx" ON "site_build" USING btree ("queued_at");--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_exit_started_by_user_id_fk" FOREIGN KEY ("exit_started_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_exit_reason_id_lookup_id_fk" FOREIGN KEY ("exit_reason_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_exit_party_id_party_id_fk" FOREIGN KEY ("exit_party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_exited_by_user_id_fk" FOREIGN KEY ("exited_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "object_import_batch_idx" ON "object" USING btree ("import_batch_id");