CREATE TYPE "public"."acquisition_decision" AS ENUM('approved', 'declined');--> statement-breakpoint
CREATE TYPE "public"."derivative_status" AS ENUM('pending', 'ready', 'failed', 'none');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('image', 'audio', 'video');--> statement-breakpoint
CREATE TYPE "public"."object_status" AS ENUM('received', 'under_review', 'accessioned', 'exited', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."party_kind" AS ENUM('person', 'organisation', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."procedure_type" AS ENUM('entry', 'review', 'approve', 'decline', 'accession', 'accession_number_change', 'exit', 'delete', 'restore');--> statement-breakpoint
CREATE TYPE "public"."valuation_type" AS ENUM('insurance', 'market', 'replacement', 'other');--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('public', 'private', 'restricted');--> statement-breakpoint
CREATE TABLE "collection_group" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "collection_group_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"description" text,
	"source_party_id" integer,
	"acquisition_reference" text,
	"visibility" "visibility" DEFAULT 'private' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "media_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"object_id" integer NOT NULL,
	"kind" "media_kind" NOT NULL,
	"original_path" text NOT NULL,
	"original_filename" text NOT NULL,
	"mime" text NOT NULL,
	"size" bigint NOT NULL,
	"checksum" text NOT NULL,
	"width" integer,
	"height" integer,
	"is_primary" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"caption" text,
	"alt_text" text,
	"visibility" "visibility" DEFAULT 'private' NOT NULL,
	"restricted_reason_id" integer,
	"rights_id" integer,
	"derivatives" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"derivative_status" "derivative_status" DEFAULT 'pending' NOT NULL,
	"derivative_error" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_restricted_has_reason" CHECK ("media"."visibility" <> 'restricted' OR "media"."restricted_reason_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "movement" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "movement_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"object_id" integer NOT NULL,
	"from_location_id" integer,
	"to_location_id" integer NOT NULL,
	"moved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"moved_by" text,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "object" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "object_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"object_number" text NOT NULL,
	"accession_number" text,
	"accession_sort_key" text,
	"status" "object_status" DEFAULT 'received' NOT NULL,
	"status_before_delete" "object_status",
	"title" text NOT NULL,
	"description" text,
	"object_type_id" integer,
	"material_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"subject_tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"maker" text,
	"date_made" text,
	"date_made_from" integer,
	"date_made_to" integer,
	"height_mm" numeric,
	"width_mm" numeric,
	"depth_mm" numeric,
	"weight_g" numeric,
	"dimensions_note" text,
	"credit_line" text,
	"condition_id" integer,
	"condition_note" text,
	"condition_date" date,
	"inscription" text,
	"notes" text,
	"parent_id" integer,
	"collection_group_id" integer,
	"current_location_id" integer NOT NULL,
	"visibility" "visibility" DEFAULT 'private' NOT NULL,
	"restricted_reason_id" integer,
	"restricted_note" text,
	"custom_text_1" text,
	"custom_text_2" text,
	"custom_text_3" text,
	"custom_date_1" date,
	"custom_date_2" date,
	"receipt_number" text,
	"entry_date" date,
	"entry_reason_id" integer,
	"entry_party_id" integer,
	"entry_note" text,
	"decision" "acquisition_decision",
	"decision_at" timestamp with time zone,
	"decision_by" text,
	"decision_note" text,
	"acquisition_method_id" integer,
	"acquisition_party_id" integer,
	"acquisition_date" date,
	"acquisition_note" text,
	"title_transferred" boolean DEFAULT false NOT NULL,
	"accessioned_at" timestamp with time zone,
	"accessioned_by" text,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "object_object_number_unique" UNIQUE("object_number"),
	CONSTRAINT "object_accession_number_unique" UNIQUE("accession_number"),
	CONSTRAINT "object_not_own_parent" CHECK ("object"."parent_id" IS NULL OR "object"."parent_id" <> "object"."id"),
	CONSTRAINT "object_accessioned_has_number" CHECK ("object"."status" <> 'accessioned' OR "object"."accession_number" IS NOT NULL),
	CONSTRAINT "object_restricted_has_reason" CHECK ("object"."visibility" <> 'restricted' OR "object"."restricted_reason_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "party" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "party_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"kind" "party_kind" DEFAULT 'person' NOT NULL,
	"email" text,
	"phone" text,
	"address" text,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "procedure_event" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "procedure_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"object_id" integer NOT NULL,
	"type" "procedure_type" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"event_date" date,
	"user_id" text,
	"notes" text,
	"details" jsonb
);
--> statement-breakpoint
CREATE TABLE "rights" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rights_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"label" text NOT NULL,
	"licence_code" text,
	"url" text,
	"holder" text,
	"notes" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "valuation" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "valuation_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"object_id" integer NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"valued_on" date NOT NULL,
	"type" "valuation_type" DEFAULT 'insurance' NOT NULL,
	"valuer" text,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "location" ADD COLUMN "code" text;--> statement-breakpoint
-- Existing locations get a starting code an Admin can change: INTAKE for Intake, LOC-<id> for the rest.
UPDATE "location" SET "code" = CASE WHEN "id" = (SELECT ("value"->>'intakeLocationId')::int FROM "setting" WHERE "key" = 'records') THEN 'INTAKE' ELSE 'LOC-' || "id" END;--> statement-breakpoint
ALTER TABLE "location" ALTER COLUMN "code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "collection_group" ADD CONSTRAINT "collection_group_source_party_id_party_id_fk" FOREIGN KEY ("source_party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_group" ADD CONSTRAINT "collection_group_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_group" ADD CONSTRAINT "collection_group_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_restricted_reason_id_lookup_id_fk" FOREIGN KEY ("restricted_reason_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_rights_id_rights_id_fk" FOREIGN KEY ("rights_id") REFERENCES "public"."rights"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movement" ADD CONSTRAINT "movement_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movement" ADD CONSTRAINT "movement_from_location_id_location_id_fk" FOREIGN KEY ("from_location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movement" ADD CONSTRAINT "movement_to_location_id_location_id_fk" FOREIGN KEY ("to_location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movement" ADD CONSTRAINT "movement_moved_by_user_id_fk" FOREIGN KEY ("moved_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_object_type_id_lookup_id_fk" FOREIGN KEY ("object_type_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_condition_id_lookup_id_fk" FOREIGN KEY ("condition_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_parent_id_object_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_collection_group_id_collection_group_id_fk" FOREIGN KEY ("collection_group_id") REFERENCES "public"."collection_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_current_location_id_location_id_fk" FOREIGN KEY ("current_location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_restricted_reason_id_lookup_id_fk" FOREIGN KEY ("restricted_reason_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_entry_reason_id_lookup_id_fk" FOREIGN KEY ("entry_reason_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_entry_party_id_party_id_fk" FOREIGN KEY ("entry_party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_decision_by_user_id_fk" FOREIGN KEY ("decision_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_acquisition_method_id_lookup_id_fk" FOREIGN KEY ("acquisition_method_id") REFERENCES "public"."lookup"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_acquisition_party_id_party_id_fk" FOREIGN KEY ("acquisition_party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_accessioned_by_user_id_fk" FOREIGN KEY ("accessioned_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object" ADD CONSTRAINT "object_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party" ADD CONSTRAINT "party_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party" ADD CONSTRAINT "party_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedure_event" ADD CONSTRAINT "procedure_event_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedure_event" ADD CONSTRAINT "procedure_event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valuation" ADD CONSTRAINT "valuation_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valuation" ADD CONSTRAINT "valuation_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valuation" ADD CONSTRAINT "valuation_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_object_idx" ON "media" USING btree ("object_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "media_one_primary_uq" ON "media" USING btree ("object_id") WHERE "media"."is_primary" AND "media"."active";--> statement-breakpoint
CREATE INDEX "movement_object_idx" ON "movement" USING btree ("object_id","moved_at");--> statement-breakpoint
CREATE INDEX "movement_to_idx" ON "movement" USING btree ("to_location_id","moved_at");--> statement-breakpoint
CREATE INDEX "movement_at_idx" ON "movement" USING btree ("moved_at");--> statement-breakpoint
CREATE INDEX "object_status_idx" ON "object" USING btree ("status");--> statement-breakpoint
CREATE INDEX "object_location_idx" ON "object" USING btree ("current_location_id");--> statement-breakpoint
CREATE INDEX "object_parent_idx" ON "object" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "object_group_idx" ON "object" USING btree ("collection_group_id");--> statement-breakpoint
CREATE INDEX "object_accession_sort_idx" ON "object" USING btree ("accession_sort_key");--> statement-breakpoint
CREATE INDEX "party_name_idx" ON "party" USING btree ("name");--> statement-breakpoint
CREATE INDEX "procedure_event_object_idx" ON "procedure_event" USING btree ("object_id","at");--> statement-breakpoint
CREATE INDEX "valuation_object_idx" ON "valuation" USING btree ("object_id","valued_on");--> statement-breakpoint
CREATE UNIQUE INDEX "location_code_uq" ON "location" USING btree (upper("code"));--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "object_number_seq" START 1;--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "receipt_number_seq" START 1;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "object_title_trgm_idx" ON "object" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "object_number_trgm_idx" ON "object" USING gin ("object_number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "object_accession_trgm_idx" ON "object" USING gin ("accession_number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "party_name_trgm_idx" ON "party" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
-- Starting rights statements. An Admin can rename, add or retire them in Settings, Licences and rights.
INSERT INTO "rights" ("label", "licence_code", "url", "sort_order") VALUES
	('Creative Commons Attribution 4.0', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', 10),
	('Creative Commons Attribution-ShareAlike 4.0', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 20),
	('Creative Commons Attribution-NoDerivatives 4.0', 'CC BY-ND 4.0', 'https://creativecommons.org/licenses/by-nd/4.0/', 30),
	('Creative Commons Attribution-NonCommercial 4.0', 'CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/', 40),
	('Creative Commons Attribution-NonCommercial-ShareAlike 4.0', 'CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 50),
	('Creative Commons Attribution-NonCommercial-NoDerivatives 4.0', 'CC BY-NC-ND 4.0', 'https://creativecommons.org/licenses/by-nc-nd/4.0/', 60),
	('No rights reserved (CC0)', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', 70),
	('Public Domain Mark', 'PDM 1.0', 'https://creativecommons.org/publicdomain/mark/1.0/', 80),
	('All rights reserved', NULL, NULL, 90),
	('Copyright undetermined', NULL, NULL, 100);
