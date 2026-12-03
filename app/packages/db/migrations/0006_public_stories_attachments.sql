-- Public views for stories and attachments (see 0004_public_view.sql).
-- A story or attachment is public only when it and its object are Public
-- (the object must be in public_object). Storyteller and title are shown;
-- the staff source note never is. A featured image is only given when that
-- image is itself in public_media.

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
	s.updated_at
FROM "story" s
JOIN "public_object" po ON po.id = s.object_id
LEFT JOIN "public_media" pm ON pm.id = s.featured_media_id AND pm.object_id = s.object_id
WHERE s.active AND s.visibility = 'public';
--> statement-breakpoint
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
WHERE a.active AND a.visibility = 'public';
