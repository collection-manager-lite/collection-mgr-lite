CREATE TYPE "public"."loan_direction" AS ENUM('out', 'in');--> statement-breakpoint
CREATE TYPE "public"."loan_status" AS ENUM('requested', 'agreed', 'active', 'returned', 'closed', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'loan_out';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'loan_in';--> statement-breakpoint
ALTER TYPE "public"."procedure_type" ADD VALUE 'loan_return';--> statement-breakpoint
CREATE TABLE "loan" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "loan_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"loan_number" text NOT NULL,
	"direction" "loan_direction" NOT NULL,
	"status" "loan_status" DEFAULT 'requested' NOT NULL,
	"party_id" integer NOT NULL,
	"contact_name" text,
	"purpose" text,
	"venue" text,
	"start_date" date,
	"due_date" date,
	"agreed_on" date,
	"active_on" date,
	"returned_on" date,
	"closed_on" date,
	"cancelled_on" date,
	"insurance_value" numeric(14, 2),
	"insurance_currency" text,
	"insurance_note" text,
	"credit_line" text,
	"conditions" text,
	"notes" text,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loan_loan_number_unique" UNIQUE("loan_number")
);
--> statement-breakpoint
CREATE TABLE "loan_object" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "loan_object_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"loan_id" integer NOT NULL,
	"object_id" integer NOT NULL,
	"previous_location_id" integer,
	"note" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attachment" ALTER COLUMN "object_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "attachment" ADD COLUMN "loan_id" integer;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_party_id_party_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_object" ADD CONSTRAINT "loan_object_loan_id_loan_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_object" ADD CONSTRAINT "loan_object_object_id_object_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."object"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_object" ADD CONSTRAINT "loan_object_previous_location_id_location_id_fk" FOREIGN KEY ("previous_location_id") REFERENCES "public"."location"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_object" ADD CONSTRAINT "loan_object_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_object" ADD CONSTRAINT "loan_object_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "loan_status_idx" ON "loan" USING btree ("direction","status");--> statement-breakpoint
CREATE INDEX "loan_party_idx" ON "loan" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "loan_due_idx" ON "loan" USING btree ("due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "loan_object_uq" ON "loan_object" USING btree ("loan_id","object_id") WHERE "loan_object"."active";--> statement-breakpoint
CREATE INDEX "loan_object_object_idx" ON "loan_object" USING btree ("object_id");--> statement-breakpoint
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_loan_id_loan_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachment_loan_idx" ON "attachment" USING btree ("loan_id","sort_order");--> statement-breakpoint
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_one_owner" CHECK (("attachment"."object_id" IS NULL) <> ("attachment"."loan_id" IS NULL));
--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "loan_out_number_seq" START 1;--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "loan_in_number_seq" START 1;--> statement-breakpoint
-- The On loan location: loaned out objects wait here until the loan returns.
-- Only loans move objects in and out of it; it can be renamed but not retired.
DO $$
DECLARE loc_id integer;
DECLARE loc_code text := 'ON-LOAN';
BEGIN
	IF EXISTS (SELECT 1 FROM "location" WHERE upper(code) = loc_code) THEN
		loc_code := 'ON-LOAN-SYSTEM';
	END IF;
	INSERT INTO "location" ("code", "name", "kind", "description", "sort_order")
	VALUES (loc_code, 'On loan', 'unit', 'Objects lent to other organisations. Loans move objects here and back; it cannot be chosen in Move.', 9990)
	RETURNING id INTO loc_id;
	INSERT INTO "setting" ("key", "value") VALUES ('loans', jsonb_build_object('onLoanLocationId', loc_id))
	ON CONFLICT ("key") DO UPDATE SET "value" = "setting"."value" || jsonb_build_object('onLoanLocationId', loc_id);
END $$;--> statement-breakpoint
-- Borrowed objects (on a loan in that is In) are published when Public, with the loan's credit line.
CREATE OR REPLACE VIEW "public_object" AS
WITH RECURSIVE borrowed AS (
	SELECT DISTINCT ON (lo.object_id) lo.object_id, l.credit_line
	FROM "loan_object" lo JOIN "loan" l ON l.id = lo.loan_id
	WHERE lo.active AND l.direction = 'in' AND l.status = 'active'
	ORDER BY lo.object_id, l.id DESC
),
ok(id) AS (
	SELECT o.id FROM "object" o
	WHERE o.parent_id IS NULL AND o.visibility = 'public'
		AND (o.status = 'accessioned' OR (o.status IN ('received', 'under_review') AND o.id IN (SELECT object_id FROM borrowed)))
	UNION
	SELECT c.id FROM "object" c JOIN ok ON c.parent_id = ok.id
	WHERE c.visibility = 'public'
		AND (c.status = 'accessioned' OR (c.status IN ('received', 'under_review') AND c.id IN (SELECT object_id FROM borrowed)))
),
cf AS (
	SELECT
		coalesce((SELECT value FROM "setting" WHERE key = 'customFields'), '{}'::jsonb) AS v
),
shown AS (
	SELECT
		coalesce(v->'text1'->>'label', '') <> '' AND coalesce((v->'text1'->>'showOnWebsite')::boolean, false) AS t1,
		coalesce(v->'text2'->>'label', '') <> '' AND coalesce((v->'text2'->>'showOnWebsite')::boolean, false) AS t2,
		coalesce(v->'text3'->>'label', '') <> '' AND coalesce((v->'text3'->>'showOnWebsite')::boolean, false) AS t3,
		coalesce(v->'date1'->>'label', '') <> '' AND coalesce((v->'date1'->>'showOnWebsite')::boolean, false) AS d1,
		coalesce(v->'date2'->>'label', '') <> '' AND coalesce((v->'date2'->>'showOnWebsite')::boolean, false) AS d2
	FROM cf
)
SELECT
	o.id,
	o.object_number,
	o.accession_number,
	o.accession_sort_key,
	o.title,
	o.description,
	ot.label AS object_type,
	coalesce(
		(SELECT array_agg(m.label ORDER BY m.sort_order, m.label) FROM "lookup" m WHERE m.id = ANY (o.material_ids)),
		'{}'::text[]
	) AS materials,
	o.subject_tags,
	o.maker,
	o.date_made,
	o.date_made_from,
	o.date_made_to,
	o.height_mm,
	o.width_mm,
	o.depth_mm,
	o.weight_g,
	o.dimensions_note,
	coalesce(nullif(b.credit_line, ''), o.credit_line) AS credit_line,
	o.inscription,
	o.parent_id,
	pg.id AS collection_group_id,
	pl.id AS display_location_id,
	pl.name AS display_location_name,
	CASE WHEN s.t1 THEN o.custom_text_1 END AS custom_text_1,
	CASE WHEN s.t2 THEN o.custom_text_2 END AS custom_text_2,
	CASE WHEN s.t3 THEN o.custom_text_3 END AS custom_text_3,
	CASE WHEN s.d1 THEN o.custom_date_1 END AS custom_date_1,
	CASE WHEN s.d2 THEN o.custom_date_2 END AS custom_date_2,
	o.accessioned_at,
	o.updated_at
FROM "object" o
JOIN ok ON ok.id = o.id
LEFT JOIN borrowed b ON b.object_id = o.id
CROSS JOIN shown s
LEFT JOIN "lookup" ot ON ot.id = o.object_type_id
LEFT JOIN "public_collection_group" pg ON pg.id = o.collection_group_id
LEFT JOIN "public_location" pl ON pl.id = o.current_location_id;;
