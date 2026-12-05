/**
 * Downloads the JSON Schema for stories import files.
 */

import schema from "#lib/stories-json.schema.json";
import { redirect } from "@sveltejs/kit";

/** The JSON Schema of the stories file, for people writing or checking files by hand. */
export function GET({ locals }) {
  if (!locals.user) redirect(303, "/admin/signin");
  return new Response(JSON.stringify(schema, null, 2), {
    headers: {
      "content-type": "application/schema+json; charset=utf-8",
      "content-disposition": 'attachment; filename="stories-v1.schema.json"',
    },
  });
}
