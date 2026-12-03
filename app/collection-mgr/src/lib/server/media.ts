/**
 * Media files for objects. Originals are stored untouched on the media volume
 * under a content hash path; the database keeps only the path, checksum and
 * details. Image sizes (thumb, medium, large) are made in the background with
 * sharp, following Settings, Media sizes. Sizes never carry location (GPS) or
 * other metadata. Videos get a poster frame taken with ffmpeg, which goes
 * through the same sizes; the video itself is kept as uploaded.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  max,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { audit, diff } from "./audit";
import { countIf } from "./counts";
import { db, schema } from "./db";
import { config } from "./env";
import { enqueue, QUEUE_DERIVATIVES, registerHandler } from "./jobs";
import { getSetting } from "./settings";

const m = schema.media;
const run = promisify(execFile);
/** Media kinds that get image sizes: images, and videos (from a poster frame). */
const SIZED = ["image", "video"] as const;
export class MediaRuleError extends Error {}

export const SIZES = ["thumb", "medium", "large"] as const;
export type SizeName = (typeof SIZES)[number];

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/tiff": "tif",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
};
const AUDIO_TYPES: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
};
const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

export const ACCEPT = [
  ...Object.keys(IMAGE_TYPES),
  ...Object.keys(AUDIO_TYPES),
  ...Object.keys(VIDEO_TYPES),
].join(",");

function kindOf(
  mime: string,
): { kind: "image" | "audio" | "video"; ext: string } | null {
  if (IMAGE_TYPES[mime]) return { kind: "image", ext: IMAGE_TYPES[mime] };
  if (AUDIO_TYPES[mime]) return { kind: "audio", ext: AUDIO_TYPES[mime] };
  if (VIDEO_TYPES[mime]) return { kind: "video", ext: VIDEO_TYPES[mime] };
  return null;
}

/** Resolve a stored relative path inside the media folder, refusing anything outside it. */
export function mediaPath(rel: string): string {
  const clean = normalize(rel).replace(/^(\.\.(\/|\\|$))+/, "");
  if (clean.startsWith("/") || clean.includes(".."))
    throw new Error("Bad media path");
  return join(config.mediaDir, clean);
}

export async function uploadMedia(
  objectId: number,
  files: File[],
  userId: string,
) {
  const [obj] = await db()
    .select({
      id: schema.object.id,
      status: schema.object.status,
      visibility: schema.object.visibility,
      restrictedReasonId: schema.object.restrictedReasonId,
    })
    .from(schema.object)
    .where(eq(schema.object.id, objectId));
  if (!obj) throw new MediaRuleError("Object not found.");
  if (obj.status === "deleted" || obj.status === "exited")
    throw new MediaRuleError("This record is read only.");
  const { uploadLimitMb } = await getSetting("regional");
  const { defaultMediaRightsId } = await getSetting("licensing");
  const real = files.filter((f) => f && f.size > 0);
  if (!real.length) throw new MediaRuleError("Choose at least one file.");
  for (const f of real) {
    if (!kindOf(f.type))
      throw new MediaRuleError(
        `${f.name} is not an image, audio or video file this app can store. Documents go on the Attachments tab.`,
      );
    if (f.size > uploadLimitMb * 1024 * 1024)
      throw new MediaRuleError(
        `${f.name} is larger than the ${uploadLimitMb} MB limit set in Settings.`,
      );
  }
  const [{ hasPrimary }] = await db()
    .select({ hasPrimary: count() })
    .from(m)
    .where(
      and(eq(m.objectId, objectId), eq(m.isPrimary, true), eq(m.active, true)),
    );
  const [{ top }] = await db()
    .select({ top: max(m.sortOrder) })
    .from(m)
    .where(eq(m.objectId, objectId));
  let sort = (top ?? 0) + 10;
  let primaryTaken = hasPrimary > 0;
  const created: number[] = [];
  for (const f of real) {
    const { kind, ext } = kindOf(f.type)!;
    const bytes = Buffer.from(await f.arrayBuffer());
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const rel = join(
      "originals",
      checksum.slice(0, 2),
      checksum.slice(2, 4),
      `${checksum}.${ext}`,
    );
    const abs = mediaPath(rel);
    await mkdir(dirname(abs), { recursive: true });
    const exists = await stat(abs)
      .then(() => true)
      .catch(() => false);
    if (!exists) {
      await writeFile(abs + ".part", bytes);
      await rename(abs + ".part", abs);
    }
    let width: number | null = null;
    let height: number | null = null;
    if (kind === "image") {
      try {
        const meta = await sharp(bytes).metadata();
        const turned = (meta.orientation ?? 1) >= 5;
        width = (turned ? meta.height : meta.width) ?? null;
        height = (turned ? meta.width : meta.height) ?? null;
      } catch {
        throw new MediaRuleError(
          `${f.name} could not be read as an image. It may be damaged.`,
        );
      }
    }
    const makePrimary = kind === "image" && !primaryTaken;
    if (makePrimary) primaryTaken = true;
    const [row] = await db()
      .insert(m)
      .values({
        objectId,
        kind,
        originalPath: rel,
        originalFilename: f.name.slice(0, 255),
        mime: f.type,
        size: f.size,
        checksum,
        width,
        height,
        isPrimary: makePrimary,
        sortOrder: sort,
        rightsId: defaultMediaRightsId,
        // New media starts with the object's visibility (decided 2026-12-03); it can be changed per item.
        visibility: obj.visibility,
        restrictedReasonId:
          obj.visibility === "restricted" ? obj.restrictedReasonId : null,
        derivativeStatus: kind === "audio" ? "none" : "pending",
        createdBy: userId,
        updatedBy: userId,
      })
      .returning({ id: m.id });
    sort += 10;
    created.push(row.id);
    await audit({
      userId,
      table: "media",
      recordId: row.id,
      action: "create",
      changes: diff(null, {
        objectId,
        filename: f.name,
        kind,
        isPrimary: makePrimary,
        visibility: obj.visibility,
      }),
    });
    if (kind !== "audio") await queueDerivatives(row.id);
  }
  return created;
}

/** Queue the image sizes for one media item, or make them now if the queue is not running. */
export async function queueDerivatives(mediaId: number) {
  const [row] = await db()
    .select({ kind: m.kind })
    .from(m)
    .where(eq(m.id, mediaId));
  if (!row || row.kind === "audio") return;
  await db()
    .update(m)
    .set({ derivativeStatus: "pending", derivativeError: null })
    .where(eq(m.id, mediaId));
  const queued = await enqueue(QUEUE_DERIVATIVES, { mediaId }).catch(
    () => false,
  );
  if (!queued) void makeDerivatives(mediaId).catch(() => {});
}

/**
 * Take a poster frame from a video as a PNG: one second in, or the first frame
 * for very short clips.
 */
export async function posterFrame(videoPath: string): Promise<Buffer> {
  const args = (at: string) => [
    "-hide_banner",
    "-loglevel",
    "error",
    "-ss",
    at,
    "-i",
    videoPath,
    "-frames:v",
    "1",
    "-f",
    "image2pipe",
    "-vcodec",
    "png",
    "pipe:1",
  ];
  for (const at of ["1", "0"]) {
    try {
      const { stdout } = await run("ffmpeg", args(at), {
        encoding: "buffer",
        maxBuffer: 64 * 1024 * 1024,
        timeout: 60_000,
      });
      if (stdout.length) return stdout;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT")
        throw new Error(
          "ffmpeg is not installed, so no poster frame could be made.",
        );
      if (at === "0")
        throw new Error(
          `No poster frame could be taken from this video: ${String(
            (err as { stderr?: Buffer }).stderr ?? (err as Error).message,
          )
            .trim()
            .slice(0, 300)}`,
        );
    }
  }
  throw new Error("No poster frame could be taken from this video.");
}

/** Make the configured sizes for one image, or for a video's poster frame. Runs as a background job. */
export async function makeDerivatives(mediaId: number) {
  const [row] = await db().select().from(m).where(eq(m.id, mediaId));
  if (!row || (row.kind !== "image" && row.kind !== "video")) return;
  const sizes = await getSetting("mediaSizes");
  try {
    const input =
      row.kind === "video"
        ? await posterFrame(mediaPath(row.originalPath))
        : await readFile(mediaPath(row.originalPath));
    const out: Record<
      string,
      { path: string; width: number; height: number; format: string }
    > = {};
    const dir = join("derived", String(row.id));
    await mkdir(mediaPath(dir), { recursive: true });
    for (const name of SIZES) {
      const spec = sizes[name];
      // rotate() applies the camera orientation; sharp drops all metadata (including GPS) unless asked to keep it.
      let img = sharp(input, { limitInputPixels: 268_402_689 })
        .rotate()
        .resize({
          width: spec.longEdge,
          height: spec.longEdge,
          fit: "inside",
          withoutEnlargement: true,
        });
      img =
        spec.format === "jpeg"
          ? img.jpeg({ quality: 82, mozjpeg: true })
          : spec.format === "avif"
            ? img.avif({ quality: 55 })
            : img.webp({ quality: 80 });
      const { data, info } = await img.toBuffer({ resolveWithObject: true });
      const rel = join(
        dir,
        `${name}.${spec.format === "jpeg" ? "jpg" : spec.format}`,
      );
      await writeFile(mediaPath(rel), data);
      out[name] = {
        path: rel,
        width: info.width,
        height: info.height,
        format: spec.format,
      };
    }
    // Remove sizes from an earlier format that are no longer referenced.
    for (const old of Object.values(
      (row.derivatives ?? {}) as Record<string, { path: string }>,
    )) {
      if (old?.path && !Object.values(out).some((n) => n.path === old.path))
        await rm(mediaPath(old.path), { force: true });
    }
    const poster =
      row.kind === "video" && (!row.width || !row.height)
        ? await sharp(input)
            .metadata()
            .catch(() => null)
        : null;
    await db()
      .update(m)
      .set({
        derivatives: out,
        derivativeStatus: "ready",
        derivativeError: null,
        // Record a video's frame size so pages can reserve the right space.
        ...(poster?.width && poster?.height
          ? { width: poster.width, height: poster.height }
          : {}),
      })
      .where(eq(m.id, mediaId));
  } catch (err) {
    await db()
      .update(m)
      .set({
        derivativeStatus: "failed",
        derivativeError: String((err as Error).message).slice(0, 500),
      })
      .where(eq(m.id, mediaId));
    throw err;
  }
}

registerHandler(QUEUE_DERIVATIVES, ({ mediaId }) => makeDerivatives(mediaId));

/** On start up: queue anything left pending (for example after a restart mid job). */
export async function sweepPendingDerivatives() {
  const rows = await db()
    .select({ id: m.id })
    .from(m)
    .where(
      and(
        inArray(m.kind, [...SIZED]),
        eq(m.active, true),
        // Videos uploaded before poster frames existed have no sizes yet ('none').
        or(
          eq(m.derivativeStatus, "pending"),
          and(eq(m.kind, "video"), eq(m.derivativeStatus, "none")),
        ),
      ),
    )
    .limit(5000);
  for (const r of rows) {
    await db()
      .update(m)
      .set({ derivativeStatus: "pending" })
      .where(and(eq(m.id, r.id), eq(m.derivativeStatus, "none")));
    await enqueue(QUEUE_DERIVATIVES, { mediaId: r.id }).catch(() => {});
  }
  return rows.length;
}

/** "Make all sizes again" after the sizes change in Settings. */
export async function regenerateAll(userId: string) {
  const rows = await db()
    .select({ id: m.id })
    .from(m)
    .where(and(inArray(m.kind, [...SIZED]), eq(m.active, true)));
  for (const r of rows) await queueDerivatives(r.id);
  await audit({
    userId,
    table: "media",
    recordId: "all",
    action: "regenerate",
    note: `${rows.length} images and videos`,
  });
  return rows.length;
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------

async function getRow(id: number) {
  const [row] = await db().select().from(m).where(eq(m.id, id));
  if (!row) throw new MediaRuleError("Media not found.");
  return row;
}

export async function updateMedia(
  id: number,
  patch: {
    caption?: string | null;
    altText?: string | null;
    visibility?: "public" | "private" | "restricted";
    restrictedReasonId?: number | null;
    rightsId?: number | null;
  },
  userId: string,
) {
  const row = await getRow(id);
  const next = { ...patch };
  const vis = next.visibility ?? row.visibility;
  if (
    vis === "restricted" &&
    !(next.restrictedReasonId ?? row.restrictedReasonId)
  )
    throw new MediaRuleError("Choose a reason for Restricted.");
  if (vis !== "restricted") next.restrictedReasonId = null;
  const before = Object.fromEntries(
    Object.keys(next).map((k) => [k, (row as Record<string, unknown>)[k]]),
  );
  const changes = diff(before, next);
  if (!Object.keys(changes).length) return;
  await db()
    .update(m)
    .set({ ...next, updatedBy: userId })
    .where(eq(m.id, id));
  await audit({
    userId,
    table: "media",
    recordId: id,
    action: "update",
    changes,
  });
}

export async function setPrimary(id: number, userId: string) {
  const row = await getRow(id);
  if (row.kind !== "image")
    throw new MediaRuleError("Only an image can be the primary image.");
  if (!row.active) throw new MediaRuleError("Restore this file first.");
  await db().transaction(async (tx) => {
    await tx
      .update(m)
      .set({ isPrimary: false })
      .where(and(eq(m.objectId, row.objectId), eq(m.isPrimary, true)));
    await tx
      .update(m)
      .set({ isPrimary: true, updatedBy: userId })
      .where(eq(m.id, id));
  });
  await audit({
    userId,
    table: "media",
    recordId: id,
    action: "primary",
    changes: { isPrimary: { before: false, after: true } },
  });
}

export async function moveMedia(
  id: number,
  direction: "up" | "down",
  userId: string,
) {
  const row = await getRow(id);
  const list = await db()
    .select({ id: m.id })
    .from(m)
    .where(and(eq(m.objectId, row.objectId), eq(m.active, true)))
    .orderBy(asc(m.sortOrder), asc(m.id));
  const i = list.findIndex((x) => x.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db().transaction(async (tx) => {
    for (const [n, x] of list.entries())
      await tx
        .update(m)
        .set({ sortOrder: (n + 1) * 10 })
        .where(eq(m.id, x.id));
  });
  await audit({
    userId,
    table: "media",
    recordId: id,
    action: "reorder",
    note: direction,
  });
}

/** Retire a file (never deleted). If it was primary, the next image becomes primary. */
export async function setMediaActive(
  id: number,
  active: boolean,
  userId: string,
) {
  const row = await getRow(id);
  await db().transaction(async (tx) => {
    await tx
      .update(m)
      .set({
        active,
        isPrimary: active ? row.isPrimary : false,
        updatedBy: userId,
      })
      .where(eq(m.id, id));
    if (!active && row.isPrimary) {
      const [next] = await tx
        .select({ id: m.id })
        .from(m)
        .where(
          and(
            eq(m.objectId, row.objectId),
            eq(m.active, true),
            eq(m.kind, "image"),
            ne(m.id, id),
          ),
        )
        .orderBy(asc(m.sortOrder), asc(m.id))
        .limit(1);
      if (next)
        await tx.update(m).set({ isPrimary: true }).where(eq(m.id, next.id));
    }
    if (active && row.kind === "image") {
      const [{ n }] = await tx
        .select({ n: count() })
        .from(m)
        .where(
          and(
            eq(m.objectId, row.objectId),
            eq(m.isPrimary, true),
            eq(m.active, true),
          ),
        );
      if (n === 0)
        await tx.update(m).set({ isPrimary: true }).where(eq(m.id, id));
    }
  });
  await audit({
    userId,
    table: "media",
    recordId: id,
    action: active ? "restore" : "retire",
    changes: { active: { before: !active, after: active } },
  });
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function mediaForObject(objectId: number, includeRetired = false) {
  return db()
    .select()
    .from(m)
    .where(
      includeRetired
        ? eq(m.objectId, objectId)
        : and(eq(m.objectId, objectId), eq(m.active, true)),
    )
    .orderBy(desc(m.active), asc(m.sortOrder), asc(m.id));
}

export interface MediaFilters {
  q?: string;
  kind?: "image" | "audio" | "video" | null;
  rights?: "none" | number | null;
  attention?: "no-rights" | "no-alt" | "failed" | null;
  page?: number;
  pageSize?: number;
}

export async function listMedia(f: MediaFilters) {
  const o = schema.object;
  const where: SQL[] = [eq(m.active, true), ne(o.status, "deleted")];
  if (f.kind) where.push(eq(m.kind, f.kind));
  if (f.rights === "none") where.push(isNull(m.rightsId));
  else if (typeof f.rights === "number") where.push(eq(m.rightsId, f.rights));
  if (f.attention === "no-rights") where.push(isNull(m.rightsId));
  if (f.attention === "no-alt")
    where.push(
      and(eq(m.kind, "image"), or(isNull(m.altText), eq(m.altText, "")))!,
    );
  if (f.attention === "failed") where.push(eq(m.derivativeStatus, "failed"));
  const q = f.q?.trim();
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    where.push(
      or(
        ilike(m.caption, like),
        ilike(m.originalFilename, like),
        ilike(o.title, like),
        ilike(o.objectNumber, like),
        ilike(o.accessionNumber, like),
      )!,
    );
  }
  const pageSize = f.pageSize ?? 30;
  const page = Math.max(1, f.page ?? 1);
  const w = and(...where);
  const [rows, [{ total }]] = await Promise.all([
    db()
      .select({
        id: m.id,
        kind: m.kind,
        caption: m.caption,
        altText: m.altText,
        visibility: m.visibility,
        rightsId: m.rightsId,
        isPrimary: m.isPrimary,
        derivativeStatus: m.derivativeStatus,
        filename: m.originalFilename,
        objectNumber: o.objectNumber,
        accessionNumber: o.accessionNumber,
        title: o.title,
        objectVisibility: o.visibility,
      })
      .from(m)
      .innerJoin(o, eq(o.id, m.objectId))
      .where(w)
      .orderBy(desc(m.createdAt), desc(m.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db()
      .select({ total: count() })
      .from(m)
      .innerJoin(o, eq(o.id, m.objectId))
      .where(w),
  ]);
  return {
    rows,
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function mediaAttentionCounts() {
  const o = schema.object;
  // One pass over media for every number.
  const [c] = await db()
    .select({
      total: countIf(sql`true`),
      noRights: countIf(isNull(m.rightsId)),
      noAlt: countIf(
        and(eq(m.kind, "image"), or(isNull(m.altText), eq(m.altText, ""))),
      ),
      failed: countIf(eq(m.derivativeStatus, "failed")),
    })
    .from(m)
    .innerJoin(o, eq(o.id, m.objectId))
    .where(and(eq(m.active, true), ne(o.status, "deleted")));
  return c;
}

/** File to send for a media item and size; falls back to the original while sizes are being made. */
export async function mediaFile(id: number, size: SizeName | "original") {
  const row = await getRow(id);
  const derived = (row.derivatives ?? {}) as Record<
    string,
    { path: string; format: string }
  >;
  if (size !== "original" && derived[size]) {
    const d = derived[size];
    const type = d.format === "jpeg" ? "image/jpeg" : `image/${d.format}`;
    return {
      path: mediaPath(d.path),
      type,
      etag: `${row.checksum}-${size}-${d.format}`,
      filename: null as string | null,
    };
  }
  return {
    path: mediaPath(row.originalPath),
    type: row.mime,
    etag: row.checksum,
    filename: row.originalFilename,
  };
}
