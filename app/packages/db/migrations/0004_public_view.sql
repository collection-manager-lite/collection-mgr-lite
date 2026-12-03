-- The public view: the single place that decides what the public can see.
-- The website build (and later the open API) read only these views, so the
-- rule "only Public records, never valuations, contact details or staff notes"
-- is written once.
--
-- Objects:  Accessioned and Public, and every parent up the assembly is too.
-- Media:    active images whose sizes are ready, Public, on a public object.
-- Groups:   active and Public collection groups.
-- Places:   active locations marked as public display.
-- Custom fields appear only when an Admin labelled them and ticked "Show on website".

CREATE VIEW "public_location" AS
SELECT l.id, l.name, l.kind
FROM "location" l
WHERE l.active AND l.is_public_display;
--> statement-breakpoint
CREATE VIEW "public_collection_group" AS
SELECT g.id, g.name, g.description, g.updated_at
FROM "collection_group" g
WHERE g.active AND g.visibility = 'public';
--> statement-breakpoint
CREATE VIEW "public_object" AS
WITH RECURSIVE ok(id) AS (
	SELECT o.id FROM "object" o
	WHERE o.parent_id IS NULL AND o.status = 'accessioned' AND o.visibility = 'public'
	UNION
	SELECT c.id FROM "object" c JOIN ok ON c.parent_id = ok.id
	WHERE c.status = 'accessioned' AND c.visibility = 'public'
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
	o.credit_line,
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
CROSS JOIN shown s
LEFT JOIN "lookup" ot ON ot.id = o.object_type_id
LEFT JOIN "public_collection_group" pg ON pg.id = o.collection_group_id
LEFT JOIN "public_location" pl ON pl.id = o.current_location_id;
--> statement-breakpoint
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
WHERE m.active AND m.visibility = 'public' AND m.kind = 'image' AND m.derivative_status = 'ready';
