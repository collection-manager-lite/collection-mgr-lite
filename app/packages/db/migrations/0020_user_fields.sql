CREATE TYPE "public"."user_field_record" AS ENUM('object', 'collection', 'story');--> statement-breakpoint
CREATE TYPE "public"."user_field_type" AS ENUM('text', 'longtext', 'number', 'date', 'boolean', 'choice', 'link');--> statement-breakpoint
CREATE TABLE "user_field" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "user_field_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"code" text GENERATED ALWAYS AS ('UF-' || lpad(id::text, 4, '0')) STORED NOT NULL,
	"record_type" "user_field_record" NOT NULL,
	"section" text DEFAULT 'more' NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"data_type" "user_field_type" NOT NULL,
	"choices" text[] DEFAULT '{}'::text[] NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"show_on_website" boolean DEFAULT false NOT NULL,
	"show_in_api" boolean DEFAULT false NOT NULL,
	"restricted" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"legacy_key" text,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "collection_group" ADD COLUMN "user_fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "user_fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "story" ADD COLUMN "user_fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user_field" ADD CONSTRAINT "user_field_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_field" ADD CONSTRAINT "user_field_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_field_code_uq" ON "user_field" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "user_field_legacy_key_uq" ON "user_field" USING btree ("legacy_key");--> statement-breakpoint
CREATE INDEX "user_field_record_idx" ON "user_field" USING btree ("record_type","active","sort_order");--> statement-breakpoint
-- User fields replace the five fixed custom fields (the Team, 10 December 2026).
-- Each old slot that has a label, or holds any value, becomes a user field in
-- the object's "More fields" section, keeping its label, hint and website
-- switch (the open API used the website switch, so it gets the same), and its
-- values move into object.user_fields under the new code. An unlabelled slot
-- with values becomes a retired field so nothing typed is lost. legacy_key
-- remembers the old slot so CSV and JSON files made before still import.
DO $$
DECLARE
	cf jsonb := coalesce((SELECT value FROM "setting" WHERE key = 'customFields'), '{}'::jsonb);
	m record;
	used boolean;
	new_code text;
	n integer := 0;
BEGIN
	FOR m IN SELECT * FROM (VALUES
		('text1', 'custom_text_1', 'Custom text 1', 'text'),
		('text2', 'custom_text_2', 'Custom text 2', 'text'),
		('text3', 'custom_text_3', 'Custom text 3', 'text'),
		('date1', 'custom_date_1', 'Custom date 1', 'date'),
		('date2', 'custom_date_2', 'Custom date 2', 'date')
	) AS v(k, col, fallback, t) LOOP
		EXECUTE format('SELECT EXISTS (SELECT 1 FROM "object" WHERE %I IS NOT NULL AND %I::text <> %L)', m.col, m.col, '') INTO used;
		CONTINUE WHEN coalesce(trim(cf->m.k->>'label'), '') = '' AND NOT used;
		n := n + 1;
		INSERT INTO "user_field" (record_type, section, name, description, data_type, show_on_website, show_in_api, active, sort_order, legacy_key)
		VALUES (
			'object', 'more',
			coalesce(nullif(trim(cf->m.k->>'label'), ''), m.fallback),
			nullif(trim(coalesce(cf->m.k->>'hint', '')), ''),
			m.t::user_field_type,
			coalesce((cf->m.k->>'showOnWebsite')::boolean, false),
			coalesce((cf->m.k->>'showOnWebsite')::boolean, false),
			coalesce(trim(cf->m.k->>'label'), '') <> '',
			n * 10,
			m.k
		)
		RETURNING code INTO new_code;
		EXECUTE format('UPDATE "object" SET user_fields = user_fields || jsonb_build_object(%L, %I::text) WHERE %I IS NOT NULL AND %I::text <> %L', new_code, m.col, m.col, m.col, '');
	END LOOP;
END
$$;--> statement-breakpoint
DELETE FROM "setting" WHERE key = 'customFields';--> statement-breakpoint
-- The public views are rebuilt without the old custom columns. Views that
-- read public_object are dropped first and made again unchanged.
DROP VIEW "public_attachment";--> statement-breakpoint
DROP VIEW "public_story";--> statement-breakpoint
DROP VIEW "public_media";--> statement-breakpoint
DROP VIEW "public_object";--> statement-breakpoint
DROP FUNCTION website_custom_field_shown(text);--> statement-breakpoint
-- The user field values the public may see: active, not restricted, and
-- switched on for the website or for the open API. Each public view carries
-- two columns, website_fields and api_fields, so the two switches stay apart.
CREATE FUNCTION public_user_fields(rec user_field_record, vals jsonb, channel text) RETURNS jsonb LANGUAGE sql STABLE AS $$
	SELECT CASE WHEN vals IS NULL OR vals = '{}'::jsonb THEN '{}'::jsonb ELSE (
		SELECT coalesce(jsonb_object_agg(f.code, vals->f.code), '{}'::jsonb)
		FROM "user_field" f
		WHERE f.record_type = rec AND f.active AND NOT f.restricted
			AND CASE WHEN channel = 'api' THEN f.show_in_api ELSE f.show_on_website END
			AND vals ? f.code
	) END
$$;--> statement-breakpoint
-- Definitions of the user fields the public may see (names, types, sections),
-- so the website build and the API never read user_field itself.
CREATE VIEW "public_user_field" AS
SELECT f.code, f.record_type, f.section, f.name, f.data_type, f.sort_order, f.show_on_website, f.show_in_api
FROM "user_field" f
WHERE f.active AND NOT f.restricted AND (f.show_on_website OR f.show_in_api);--> statement-breakpoint
CREATE OR REPLACE VIEW "public_collection_group" AS
SELECT g.id, g.name, g.description, g.updated_at,
	public_user_fields('collection', g.user_fields, 'website') AS website_fields,
	public_user_fields('collection', g.user_fields, 'api') AS api_fields
FROM "collection_group" g
WHERE g.active AND g.visibility = 'public';--> statement-breakpoint
CREATE VIEW "public_object" AS
SELECT
	o.id, o.object_number, o.accession_number, o.accession_sort_key, o.title, o.description,
	ot.label AS object_type,
	coalesce((SELECT array_agg(m.label ORDER BY m.sort_order, m.label) FROM "lookup" m WHERE m.id = ANY (o.material_ids)), '{}'::text[]) AS materials,
	o.subject_tags, o.maker, o.date_made, o.date_made_from, o.date_made_to, o.height_mm, o.width_mm, o.depth_mm, o.weight_g, o.dimensions_note,
	coalesce(nullif(b.credit_line, ''), o.credit_line) AS credit_line,
	o.inscription, o.parent_id,
	pg.id AS collection_group_id, pl.id AS display_location_id, pl.name AS display_location_name,
	public_user_fields('object', o.user_fields, 'website') AS website_fields,
	public_user_fields('object', o.user_fields, 'api') AS api_fields,
	o.accessioned_at, o.updated_at
FROM "object" o
LEFT JOIN LATERAL (
	SELECT l.credit_line FROM loan_object lo JOIN loan l ON l.id = lo.loan_id
	WHERE lo.object_id = o.id AND lo.active AND l.direction = 'in' AND l.status = 'active'
	ORDER BY l.id DESC LIMIT 1
) b ON o.status IN ('received', 'under_review')
LEFT JOIN "lookup" ot ON ot.id = o.object_type_id
LEFT JOIN "public_collection_group" pg ON pg.id = o.collection_group_id
LEFT JOIN "public_location" pl ON pl.id = o.current_location_id
WHERE o.visibility = 'public'
	AND (o.status = 'accessioned' OR (o.status IN ('received', 'under_review') AND EXISTS (SELECT 1 FROM loan_object lo JOIN loan l ON l.id = lo.loan_id WHERE lo.object_id = o.id AND lo.active AND l.direction = 'in' AND l.status = 'active')))
	AND (o.parent_id IS NULL OR object_chain_public(o.parent_id));--> statement-breakpoint
CREATE VIEW "public_media" AS
SELECT
	m.id,
	m.object_id,
	m.kind,
	m.derivatives,
	m.width,
	m.height,
	m.is_primary,
	m.sort_order,
	m.caption,
	m.alt_text,
	m.original_path,
	m.mime,
	r.label AS rights_label,
	r.licence_code AS rights_code,
	r.url AS rights_url,
	r.holder AS rights_holder,
	m.updated_at
FROM "media" m
JOIN "public_object" po ON po.id = m.object_id
LEFT JOIN "rights" r ON r.id = m.rights_id
WHERE m.active AND m.visibility = 'public' AND m.kind = 'image' AND m.derivative_status = 'ready';--> statement-breakpoint
CREATE VIEW "public_story" AS
SELECT
	s.id,
	s.object_id,
	s.title,
	s.body,
	s.storyteller,
	pm.id AS featured_media_id,
	s.sort_order,
	s.created_at,
	s.updated_at,
	public_user_fields('story', s.user_fields, 'website') AS website_fields,
	public_user_fields('story', s.user_fields, 'api') AS api_fields
FROM "story" s
JOIN "public_object" po ON po.id = s.object_id
LEFT JOIN "public_media" pm ON pm.id = s.featured_media_id AND pm.object_id = s.object_id
WHERE s.active AND s.visibility = 'public';--> statement-breakpoint
CREATE VIEW "public_attachment" AS
SELECT
	a.id,
	a.object_id,
	a.title,
	a.description,
	a.original_filename,
	a.path,
	a.mime,
	a.size,
	a.checksum,
	CASE WHEN a.preview_status = 'ready' THEN a.preview_path END AS preview_path,
	a.page_count,
	a.sort_order,
	a.updated_at
FROM "attachment" a
JOIN "public_object" po ON po.id = a.object_id
WHERE a.active AND a.visibility = 'public';--> statement-breakpoint
ALTER TABLE "object" DROP COLUMN "custom_text_1";--> statement-breakpoint
ALTER TABLE "object" DROP COLUMN "custom_text_2";--> statement-breakpoint
ALTER TABLE "object" DROP COLUMN "custom_text_3";--> statement-breakpoint
ALTER TABLE "object" DROP COLUMN "custom_date_1";--> statement-breakpoint
ALTER TABLE "object" DROP COLUMN "custom_date_2";