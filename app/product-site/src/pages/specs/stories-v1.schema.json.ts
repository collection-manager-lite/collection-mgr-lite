/**
 * /specs/stories-v1.schema.json: the stories JSON Schema, published straight from the staff app's own
 * copy (app/collection-mgr/src/lib/stories-json.schema.json) at build time, so the product site can
 * never drift from the schema the import actually checks against.
 */
import type { APIRoute } from "astro";
import schema from "../../../../collection-mgr/src/lib/stories-json.schema.json";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(schema, null, 2) + "\n", { headers: { "Content-Type": "application/schema+json; charset=utf-8" } });
