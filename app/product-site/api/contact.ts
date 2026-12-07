/**
 * Vercel Function for the contact form: POST /api/contact. The work is in server/contact.ts.
 * Set the SMTP_* and CONTACT_* variables in the Vercel project (Settings, Environment Variables).
 */
import { handleContact, type ContactEnv } from "../server/contact.js";

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) return json(413, { ok: false, error: "invalid" });
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json(400, { ok: false, error: "invalid" });
  }
  const client = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const answer = await handleContact(input, process.env as ContactEnv, client);
  return json(answer.status, answer.body);
}
