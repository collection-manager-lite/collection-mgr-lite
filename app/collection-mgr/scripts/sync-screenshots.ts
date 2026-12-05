/**
 * Copies the screenshots in docs/screenshots/ (the PNG originals) to the
 * places that show them, as WebP:
 *
 *  - static/admin/help-images/  every screenshot, for the in-app help
 *    (shown in a topic with ![Alt text](screen:name))
 *  - app/product-site/public/screens/  the ones in PRODUCT_SITE below, for
 *    the product website's carousels (src/data/screens.ts)
 *
 * Desktop originals wider than 1600 px (capture.mjs saves them at double
 * resolution) are first scaled to 1600 x 1000 in place.
 *
 * Run with `npm run screenshots:sync` after capturing new screenshots
 * (see docs/screenshots/README.md).
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(appRoot, "..", "..");
const shots = join(repo, "docs", "screenshots");
const helpDir = join(appRoot, "static", "admin", "help-images");
const siteDir = join(repo, "app", "product-site", "public", "screens");

/** Product site file name: screenshot it is made from (desktop/ or phone/). */
const PRODUCT_SITE: Record<string, string> = {
  "dashboard.webp": "desktop/dashboard",
  "objects-list.webp": "desktop/objects-list",
  "object-record.webp": "desktop/object-record",
  "stocktake.webp": "desktop/stocktake",
  "collection.webp": "desktop/collection",
  "labels.webp": "desktop/labels",
  "object-media.webp": "desktop/object-media",
  "import.webp": "desktop/import",
  "website-home.webp": "desktop/website-home",
  "website-object.webp": "desktop/website-object",
  "open-api.webp": "desktop/open-api",
  "dashboard-dark.webp": "desktop/dashboard-dark",
  "phone-dashboard.webp": "phone/phone-dashboard",
  "phone-object.webp": "phone/phone-object",
  "phone-stocktake-report.webp": "phone/phone-stocktake",
  "phone-objects.webp": "phone/phone-objects",
  "phone-object-dark.webp": "phone/phone-object-dark",
};

mkdirSync(helpDir, { recursive: true });
let help = 0;
for (const kind of ["desktop", "phone"]) {
  for (const file of readdirSync(join(shots, kind)).filter((f) =>
    f.endsWith(".png"),
  )) {
    const name = file.replace(/\.png$/, "");
    const path = join(shots, kind, file);
    if (
      kind === "desktop" &&
      ((await sharp(path).metadata()).width ?? 0) > 1600
    ) {
      const scaled = await sharp(path)
        .resize({ width: 1600, height: 1000 })
        .png()
        .toBuffer();
      writeFileSync(path, scaled);
    }
    await sharp(join(shots, kind, file))
      .resize({ width: kind === "desktop" ? 1200 : 390 })
      .webp({ quality: 80 })
      .toFile(join(helpDir, `${name}.webp`));
    help++;
  }
}

let site = 0;
for (const [out, from] of Object.entries(PRODUCT_SITE)) {
  const phone = from.startsWith("phone/");
  await sharp(join(shots, `${from}.png`))
    .resize(
      phone
        ? { width: 600 }
        : { width: 1600, height: 1000, fit: "cover", position: "top" },
    )
    .webp({ quality: 82 })
    .toFile(join(siteDir, out));
  site++;
}
console.log(
  `Screenshots synced: ${help} for the in-app help, ${site} for the product site.`,
);
