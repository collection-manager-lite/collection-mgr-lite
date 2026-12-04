/**
 * How many objects one Collection Manager Lite server handles. Every capacity figure on the site
 * comes from this file, so a new round of measurements means editing these values only.
 * Source: analysis/capacity-analysis.md (capacity analysis, measured on synthetic data).
 */
export const capacity = {
  /** When the figures were measured (YYYY-MM-DD). */
  measured: "2026-12-04",
  /** The app version measured (commit). */
  commit: "227aecd",
  /** The test server. */
  server: { cpus: 2, ramGb: 4 },
  /** Objects with every staff page and API call under `fastSeconds`. */
  comfortableObjects: 100_000,
  fastSeconds: 0.5,
  /** Objects where every staff list, count and sort is still under `fastSeconds` (commit 227aecd). */
  largeObjects: 500_000,
  /** Opening one object at largeObjects, in milliseconds. */
  openObjectMs: 2,
  /** The public website's Objects page on a phone, at any collection size, in seconds. */
  websiteObjectsPageSeconds: 0.2,
  /** Photo storage per object, in megabytes (estimate). */
  photoMbPerObject: 8,
  /** The table on the product info page. */
  rows: [
    { objects: 10_000, staff: "Instant everywhere", website: "Instant; build about 10 s", api: "Instant", photos: "about 80 GB" },
    { objects: 50_000, staff: "Instant; dashboard 0.2 s", website: "Objects page 0.2 s on a phone; build about 1.5 min", api: "Under 0.1 s, keyword search totals 0.3 s", photos: "about 400 GB" },
    { objects: 100_000, staff: "Dashboard 0.4 s, sorts about 0.1 s", website: "Build about 6 min", api: "Search totals 0.6 s, everything else under 0.2 s", photos: "about 800 GB" },
    { objects: 500_000, staff: "Every list, count and sort under 0.5 s; dashboard instant from a 60 s cache", website: "Needs more than 4 GB of memory to build", api: "One object or page in about 10 ms; keyword search totals about 0.5 s", photos: "about 4 TB" },
  ],
} as const;

/** 100000 as "100,000". */
export const n = (value: number): string => value.toLocaleString("en-AU");
