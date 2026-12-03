CREATE TYPE "public"."stocktake_method" AS ENUM('scan', 'photo', 'typed', 'tick', 'whole');--> statement-breakpoint
CREATE TYPE "public"."stocktake_review" AS ENUM('moved', 'left');--> statement-breakpoint
CREATE TYPE "public"."stocktake_status" AS ENUM('open', 'finished', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'missing';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'found';--> statement-breakpoint
CREATE TABLE "stocktake" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stocktake_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"stocktake_number" text NOT NULL,
	"name" text,
	"status" "stocktake_status" DEFAULT 'open' NOT NULL,
	"location_id" integer NOT NULL,
	"include_sublocations" boolean DEFAULT true NOT NULL,
	"notes" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_by" text,
	"finished_at" timestamp with time zone,
	"finished_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"expected_count" integer,
	"found_count" integer,
	"missing_count" integer,
	"misplaced_count" integer,
	"unknown_count" integer,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stocktake_stocktake_number_unique" UNIQUE("stocktake_number")
);
--> statement-breakpoint
CREATE TABLE "stocktake_event" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stocktake_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"stocktake_id" integer NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text,
	"action" text NOT NULL,
	"object_id" integer,
	"code" text,
	"method" "stocktake_method",
	"location_id" integer,
	"condition_id" integer,
	"note" text,
	"happened_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text NOT NULL,
	"device" text,
	CONSTRAINT "stocktake_event_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "stocktake_item" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stocktake_item_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"stocktake_id" integer NOT NULL,
	"object_id" integer NOT NULL,
	"expected" boolean NOT NULL,
	"expected_location_id" integer,
	"found_at" timestamp with time zone,
	"found_by" text,
	"found_location_id" integer,
	"method" "stocktake_method",
	"condition_id" integer,
	"note" text,
	"review" "stocktake_review",
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"last_event_id" bigint,
	"last_event_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "missing_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "missing_stocktake_id" integer;--> statement-breakpoint
ALTER TABLE "stocktake" ADD CONSTRAINT "stocktake_location_id_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake" ADD CONSTRAINT "stocktake_started_by_user_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake" ADD CONSTRAINT "stocktake_finished_by_user_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake" ADD CONSTRAINT "stocktake_cancelled_by_user_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake" ADD CONSTRAINT "stocktake_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake" ADD CONSTRAINT "stocktake_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_event" ADD CONSTRAINT "stocktake_event_stocktake_id_stocktake_id_fk" FOREIGN KEY ("stocktake_id") REFERENCES "public"."stocktake"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_event" ADD CONSTRAINT "stocktake_event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_event" ADD CONSTRAINT "stocktake_event_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_event" ADD CONSTRAINT "stocktake_event_location_id_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_event" ADD CONSTRAINT "stocktake_event_condition_id_lookup_id_fk" FOREIGN KEY ("condition_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_stocktake_id_stocktake_id_fk" FOREIGN KEY ("stocktake_id") REFERENCES "public"."stocktake"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_expected_location_id_location_id_fk" FOREIGN KEY ("expected_location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_found_by_user_id_fk" FOREIGN KEY ("found_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_found_location_id_location_id_fk" FOREIGN KEY ("found_location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_condition_id_lookup_id_fk" FOREIGN KEY ("condition_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_item" ADD CONSTRAINT "stocktake_item_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stocktake_status_idx" ON "stocktake" USING btree ("status");--> statement-breakpoint
CREATE INDEX "stocktake_location_idx" ON "stocktake" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "stocktake_event_stocktake_idx" ON "stocktake_event" USING btree ("stocktake_id","id");--> statement-breakpoint
CREATE INDEX "stocktake_event_object_idx" ON "stocktake_event" USING btree ("object_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stocktake_item_uq" ON "stocktake_item" USING btree ("stocktake_id","object_id");--> statement-breakpoint
CREATE INDEX "stocktake_item_object_idx" ON "stocktake_item" USING btree ("object_id");--> statement-breakpoint
CREATE INDEX "stocktake_item_event_idx" ON "stocktake_item" USING btree ("stocktake_id","last_event_id");--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_missing_stocktake_id_stocktake_id_fk" FOREIGN KEY ("missing_stocktake_id") REFERENCES "public"."stocktake"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "object_missing_idx" ON "object" USING btree ("missing_at");--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "stocktake_number_seq" START 1;
