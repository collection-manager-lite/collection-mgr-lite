-- Capacity: one indexed column holds everything the staff Objects search box
-- looks in, so a search reads a trigram index instead of every row. Kept by
-- Postgres (a generated column), so nothing in the app has to update it.
CREATE OR REPLACE FUNCTION object_search_text(num text, acc text, title text, maker text, description text, receipt text, entry_note text, tags text[]) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
	SELECT coalesce(num, '') || ' ' || coalesce(acc, '') || ' ' || coalesce(title, '') || ' ' || coalesce(maker, '') || ' ' || coalesce(receipt, '') || ' ' || coalesce(array_to_string(tags, ' '), '') || ' ' || coalesce(entry_note, '') || ' ' || coalesce(description, '')
$$;--> statement-breakpoint
ALTER TABLE "object" ADD COLUMN "search_text" text GENERATED ALWAYS AS (object_search_text(object_number, accession_number, title, maker, description, receipt_number, entry_note, subject_tags)) STORED;--> statement-breakpoint
CREATE INDEX "object_entry_party_idx" ON "object" USING btree ("entry_party_id");--> statement-breakpoint
CREATE INDEX "object_search_trgm_idx" ON "object" USING gin ("search_text" gin_trgm_ops);