/**
 * The contact form's back end, the same on any host: checks a message and emails it through the
 * SMTP server named in the environment. Each host's entry (api/contact.ts on Vercel) passes the
 * request body and the environment in and sends the answer back.
 *
 * Environment variables (set them in the host's project settings, never in the repository):
 *   SMTP_HOST, SMTP_PORT (587 by default), SMTP_SECURE ("true" for SSL/TLS on port 465,
 *   otherwise STARTTLS), SMTP_USER, SMTP_PASS, CONTACT_TO (where messages go),
 *   CONTACT_FROM (the sender address; SMTP_USER by default).
 */
import nodemailer from "nodemailer";

export interface ContactEnv {
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_SECURE?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  CONTACT_TO?: string;
  CONTACT_FROM?: string;
}

export interface ContactAnswer {
  status: number;
  body: { ok: true } | { ok: false; error: "invalid" | "invalid-email" | "too-many" | "not-configured" | "send-failed" };
}

const LIMITS = { name: 200, email: 254, message: 5000, answer: 200 };
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/u;

/** A small per instance limit: five messages per address per ten minutes. */
const recent = new Map<string, number[]>();
function tooMany(key: string, now = Date.now()): boolean {
  const windowMs = 10 * 60 * 1000;
  const times = (recent.get(key) ?? []).filter((t) => now - t < windowMs);
  times.push(now);
  recent.set(key, times);
  if (recent.size > 5000) recent.clear();
  return times.length > 5;
}

const text = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
/** Header values may not carry line breaks. */
const oneLine = (value: string): string => value.replace(/[\r\n]+/gu, " ");

export async function handleContact(input: unknown, env: ContactEnv, clientKey: string): Promise<ContactAnswer> {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  // The honeypot field people never see: bots fill it. Answer as if it worked.
  if (text(body.company_website, 10)) return { status: 200, body: { ok: true } };

  const name = oneLine(text(body.name, LIMITS.name));
  const email = oneLine(text(body.email, LIMITS.email));
  const message = text(body.message, LIMITS.message);
  if (!name || !message) return { status: 400, body: { ok: false, error: "invalid" } };
  if (!EMAIL.test(email)) return { status: 400, body: { ok: false, error: "invalid-email" } };
  if (tooMany(clientKey || email)) return { status: 429, body: { ok: false, error: "too-many" } };

  if (!env.SMTP_HOST || !env.CONTACT_TO) {
    console.error("[contact] SMTP_HOST and CONTACT_TO must be set in the host's environment variables.");
    return { status: 503, body: { ok: false, error: "not-configured" } };
  }

  const answers = body.answers && typeof body.answers === "object" ? (body.answers as Record<string, unknown>) : {};
  const extra = Object.entries(answers)
    .slice(0, 10)
    .map(([key, value]) => [key.replace(/[^a-z0-9_]/giu, "").slice(0, 40), text(value, LIMITS.answer)] as const)
    .filter(([key, value]) => key && value)
    .map(([key, value]) => `${key.replace(/_/gu, " ")}: ${value}`);
  const page = text(body.page, 200);

  const port = Number(env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? "" } : undefined,
  });
  try {
    await transport.sendMail({
      from: { name: "Collection Manager Lite website", address: env.CONTACT_FROM || env.SMTP_USER || env.CONTACT_TO },
      to: env.CONTACT_TO,
      replyTo: { name, address: email },
      subject: oneLine(`Website enquiry from ${name}`).slice(0, 200),
      text: [`Name: ${name}`, `Email: ${email}`, ...extra, page && `Sent from: ${page}`, "", message].filter((line) => line !== "").join("\n"),
    });
    return { status: 200, body: { ok: true } };
  } catch (error) {
    console.error("[contact] SMTP send failed:", error instanceof Error ? error.message : error);
    return { status: 502, body: { ok: false, error: "send-failed" } };
  }
}
