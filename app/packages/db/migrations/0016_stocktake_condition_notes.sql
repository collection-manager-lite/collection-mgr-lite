-- Stocktake condition notes: finishing a stocktake applied the condition picked while scanning
-- but not the note written with it. Bring those notes onto the object's condition note, for
-- finished stocktakes whose condition still stands on the object and whose note nobody has
-- changed since. The latest finished stocktake wins. Each change is written to the audit log.
WITH latest AS (
	SELECT DISTINCT ON (i.object_id)
		i.object_id, i.note, i.condition_id, s.id AS stocktake_id, s.stocktake_number, s.finished_at, s.finished_by
	FROM stocktake_item i
	JOIN stocktake s ON s.id = i.stocktake_id
	WHERE s.status = 'finished' AND i.found_at IS NOT NULL AND i.condition_id IS NOT NULL
		AND nullif(btrim(i.note), '') IS NOT NULL
	ORDER BY i.object_id, s.finished_at DESC
),
todo AS (
	SELECT l.*, o.condition_note AS before
	FROM latest l
	JOIN "object" o ON o.id = l.object_id
	WHERE o.condition_id = l.condition_id
		AND o.condition_note IS DISTINCT FROM btrim(l.note)
		AND NOT EXISTS (
			SELECT 1 FROM audit_log a
			WHERE a.table_name = 'object' AND a.record_id = o.id::text AND a.at > l.finished_at
				AND a.changes ? 'conditionNote'
		)
),
done AS (
	UPDATE "object" o SET condition_note = btrim(t.note), updated_at = now()
	FROM todo t WHERE o.id = t.object_id
	RETURNING o.id
)
INSERT INTO audit_log (user_id, table_name, record_id, action, changes, note)
SELECT t.finished_by, 'object', t.object_id::text, 'update',
	jsonb_build_object('conditionNote', jsonb_build_object('before', t.before, 'after', btrim(t.note))),
	'Stocktake ' || t.stocktake_number || ': condition note brought over (fix)'
FROM todo t JOIN done d ON d.id = t.object_id;
