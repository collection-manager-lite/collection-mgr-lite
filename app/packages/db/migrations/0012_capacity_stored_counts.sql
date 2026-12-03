ALTER TABLE "object" ADD COLUMN "parts_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "has_primary_image" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Capacity: lists showed and sorted by the number of parts and by whether a
-- primary image exists with a subquery per row, so sorting read every object.
-- Postgres now keeps both on the object row with triggers, so no app code has
-- to remember to update them.
CREATE OR REPLACE FUNCTION object_refresh_parts_count(target integer) RETURNS void LANGUAGE sql AS $$
	UPDATE "object" SET parts_count = (SELECT count(*)::int FROM "object" c WHERE c.parent_id = target AND c.status <> 'deleted')
	WHERE id = target AND parts_count IS DISTINCT FROM (SELECT count(*)::int FROM "object" c WHERE c.parent_id = target AND c.status <> 'deleted')
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION object_parts_count_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.parent_id IS NOT NULL THEN
		PERFORM object_refresh_parts_count(OLD.parent_id);
	END IF;
	IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.parent_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.parent_id IS DISTINCT FROM OLD.parent_id OR NEW.status IS DISTINCT FROM OLD.status) THEN
		PERFORM object_refresh_parts_count(NEW.parent_id);
	END IF;
	RETURN NULL;
END
$$;--> statement-breakpoint
CREATE TRIGGER object_parts_count AFTER INSERT OR DELETE OR UPDATE OF parent_id, status ON "object"
	FOR EACH ROW EXECUTE FUNCTION object_parts_count_trigger();--> statement-breakpoint
CREATE OR REPLACE FUNCTION object_refresh_primary_image(target integer) RETURNS void LANGUAGE sql AS $$
	UPDATE "object" SET has_primary_image = EXISTS (SELECT 1 FROM "media" m WHERE m.object_id = target AND m.is_primary AND m.active)
	WHERE id = target AND has_primary_image IS DISTINCT FROM EXISTS (SELECT 1 FROM "media" m WHERE m.object_id = target AND m.is_primary AND m.active)
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION media_primary_image_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP IN ('UPDATE', 'DELETE') THEN
		PERFORM object_refresh_primary_image(OLD.object_id);
	END IF;
	IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.object_id IS DISTINCT FROM OLD.object_id) THEN
		PERFORM object_refresh_primary_image(NEW.object_id);
	END IF;
	RETURN NULL;
END
$$;--> statement-breakpoint
CREATE TRIGGER media_primary_image AFTER INSERT OR DELETE OR UPDATE OF object_id, is_primary, active ON "media"
	FOR EACH ROW EXECUTE FUNCTION media_primary_image_trigger();--> statement-breakpoint
-- Fill both for existing records.
UPDATE "object" o SET parts_count = c.n FROM (SELECT parent_id, count(*)::int AS n FROM "object" WHERE parent_id IS NOT NULL AND status <> 'deleted' GROUP BY parent_id) c WHERE c.parent_id = o.id;--> statement-breakpoint
UPDATE "object" o SET has_primary_image = true WHERE EXISTS (SELECT 1 FROM "media" m WHERE m.object_id = o.id AND m.is_primary AND m.active);
