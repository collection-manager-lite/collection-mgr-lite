DROP INDEX "object_accession_sort_idx";--> statement-breakpoint
CREATE INDEX "object_catalogue_order_idx" ON "object" USING btree ("accession_sort_key","object_number");--> statement-breakpoint
-- Capacity: the public view no longer builds the whole public set on every
-- query. The old recursive CTE could not take a WHERE pushed into it, so even
-- "one object" read every object. Each row is now tested on its own: it is
-- Public and Accessioned (or a Public borrowed object on a loan in that is In),
-- and every object above it in the assembly passes the same test, up to a
-- top level object. The rule is unchanged; only how it is worked out.
-- Custom field switches are read through a small function so the view has no
-- WITH clause and Postgres can fold it into the query that uses it.
CREATE OR REPLACE FUNCTION object_chain_public(start integer) RETURNS boolean LANGUAGE plpgsql STABLE COST 5 AS $$
BEGIN
RETURN (WITH RECURSIVE anc(id, parent_id, ok, depth) AS (
	SELECT p.id, p.parent_id,
		p.visibility = 'public' AND (p.status = 'accessioned' OR (p.status IN ('received', 'under_review') AND EXISTS (SELECT 1 FROM loan_object lo JOIN loan l ON l.id = lo.loan_id WHERE lo.object_id = p.id AND lo.active AND l.direction = 'in' AND l.status = 'active'))),
		1
	FROM object p WHERE p.id = start
	UNION ALL
	SELECT p.id, p.parent_id,
		p.visibility = 'public' AND (p.status = 'accessioned' OR (p.status IN ('received', 'under_review') AND EXISTS (SELECT 1 FROM loan_object lo JOIN loan l ON l.id = lo.loan_id WHERE lo.object_id = p.id AND lo.active AND l.direction = 'in' AND l.status = 'active'))),
		a.depth + 1
	FROM object p JOIN anc a ON p.id = a.parent_id
	WHERE a.ok AND a.depth < 50
)
SELECT coalesce(bool_and(ok) AND bool_or(parent_id IS NULL), false) FROM anc);
END
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION website_custom_field_shown(field text) RETURNS boolean LANGUAGE sql STABLE AS $$
	SELECT coalesce(v->field->>'label', '') <> '' AND coalesce((v->field->>'showOnWebsite')::boolean, false)
	FROM (SELECT coalesce((SELECT value FROM "setting" WHERE key = 'customFields'), '{}'::jsonb) AS v) cf
$$;--> statement-breakpoint
CREATE OR REPLACE VIEW "public_object" AS
SELECT
	o.id, o.object_number, o.accession_number, o.accession_sort_key, o.title, o.description,
	ot.label AS object_type,
	coalesce((SELECT array_agg(m.label ORDER BY m.sort_order, m.label) FROM "lookup" m WHERE m.id = ANY (o.material_ids)), '{}'::text[]) AS materials,
	o.subject_tags, o.maker, o.date_made, o.date_made_from, o.date_made_to, o.height_mm, o.width_mm, o.depth_mm, o.weight_g, o.dimensions_note,
	coalesce(nullif(b.credit_line, ''), o.credit_line) AS credit_line,
	o.inscription, o.parent_id,
	pg.id AS collection_group_id, pl.id AS display_location_id, pl.name AS display_location_name,
	CASE WHEN (SELECT website_custom_field_shown('text1')) THEN o.custom_text_1 END AS custom_text_1,
	CASE WHEN (SELECT website_custom_field_shown('text2')) THEN o.custom_text_2 END AS custom_text_2,
	CASE WHEN (SELECT website_custom_field_shown('text3')) THEN o.custom_text_3 END AS custom_text_3,
	CASE WHEN (SELECT website_custom_field_shown('date1')) THEN o.custom_date_1 END AS custom_date_1,
	CASE WHEN (SELECT website_custom_field_shown('date2')) THEN o.custom_date_2 END AS custom_date_2,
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
	AND (o.parent_id IS NULL OR object_chain_public(o.parent_id));
