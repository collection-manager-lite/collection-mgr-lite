/**
 * JSON export of the objects matching the Objects list filters (docs/object-json.md). Recorded
 * in the change history.
 */

import { todayIn } from "#lib/format.ts";
import { audit } from "#lib/server/audit.ts";
import { exportObjectsJson } from "#lib/server/object-json.ts";
import { filtersFromUrl } from "#lib/server/object-filters.ts";
import { locationOptions } from "#lib/server/page-data.ts";
import { getSetting } from "#lib/server/settings.ts";
import { redirect } from "@sveltejs/kit";

/** JSON export of the Objects list with the same filters as on screen (all pages), as full records. */
export async function GET({ url, locals }) {
  if (!locals.user) redirect(303, "/admin/signin");
  const { base, attention } = filtersFromUrl(
    url.searchParams,
    await locationOptions(),
    locals.user.role === "admin",
  );
  const { count, pieces } = await exportObjectsJson({ ...base, attention }, locals.user.role);
  await audit({
    userId: locals.user.id,
    table: "object",
    recordId: "export",
    action: "export",
    note: `${count} objects (JSON)`,
  });
  const day = todayIn((await getSetting("regional")).timeZone);
  // Streamed a chunk at a time, so very large collections never sit in memory as one file.
  const enc = new TextEncoder();
  const it = pieces();
  const body = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      const next = await it.next();
      if (next.done) ctrl.close();
      else ctrl.enqueue(enc.encode(next.value));
    },
    async cancel() {
      await it.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="objects-${day}.json"`,
      "cache-control": "no-store",
    },
  });
}
