/**
 * The changelog: one entry per tagged release, newest first. The Changelog page and llms.txt
 * read from here, so adding a release means adding one entry at the top of this list and nothing else.
 *
 * Write for museum staff and volunteers, not developers: a short plain title and one paragraph
 * that says what changed for the people using the app. Patch releases that only fix small things
 * can share one entry (list every version in `versions`). Dates are YYYY-MM-DD, Sydney time.
 * AGENTS.md rule 14 makes an entry part of every tagged release (the Team, 13 December 2026).
 */

/** One release, or a group of small releases that shipped together. */
export interface ChangelogEntry {
  /** Version numbers without the leading v, newest first, for example ["0.5.3", "0.5.2"]. */
  versions: string[];
  /** Release date of the newest version in the entry, YYYY-MM-DD. */
  date: string;
  /** A short plain title. */
  title: string;
  /** One paragraph in plain language. */
  summary: string;
}

/** Every release so far, newest first. */
export const changelog: ChangelogEntry[] = [
  {
    versions: ["0.6.1"],
    date: "2026-12-27",
    title: "Security and reliability updates",
    summary:
      "This release updates the outside software components the app is built from, including a fix for known security flaws in a component used when your public website is published. It also fixes a problem when recording valuations: after you added one, the date was cleared and the next one could not be saved until you picked a date again. The date now stays filled in, so you can add several valuations in a row. We recommend that everyone updates.",
  },
  {
    versions: ["0.6.0"],
    date: "2026-12-13",
    title: "Hazard warnings for objects that need careful handling",
    summary:
      "You can now flag an object with one or more hazards, such as asbestos, lead, sharp edges or a heavy lift, picked from a list your Admin looks after (15 common hazards are already there, each with a handling note). Anyone who opens a flagged object sees a clear \"Warning: Hazardous object\" at the top with the handling notes, its barcode labels print with a yellow warning triangle, and the Objects list can show only objects with hazards, only those without, or one kind of hazard. Hazards stay inside the staff app and never appear on the public website. Long object titles in lists now wrap neatly instead of running into the next column.",
  },
  {
    versions: ["0.5.6"],
    date: "2026-12-13",
    title: "A new home for the project",
    summary:
      "The source code and the ready to run app now live under their own Collection Manager Lite organisation on GitHub, and the app is free for anyone to download without signing in. Nothing changes inside the app itself; installation guides and links now point to the new address.",
  },
  {
    versions: ["0.5.5"],
    date: "2026-12-12",
    title: "Less waiting after big image uploads",
    summary:
      "When many images were uploaded at once, some could be queued for processing twice. The app now skips images that are already ready, so large uploads finish sooner.",
  },
  {
    versions: ["0.5.4"],
    date: "2026-12-12",
    title: "Share your records in Dublin Core",
    summary:
      "The optional open data feed can now give each public record in Dublin Core, a simple standard format that libraries, archives and other collection websites understand. This makes it easier for others to find and reuse what you choose to share. As always, only records marked Public are included.",
  },
  {
    versions: ["0.5.3", "0.5.2", "0.5.1"],
    date: "2026-12-12",
    title: "Smoother image processing",
    summary:
      "A set of small fixes to how the app prepares photos in different sizes. The Media page now shows how many images are still being prepared, images that got stuck are picked up again automatically, and the app handles many images at once more reliably.",
  },
  {
    versions: ["0.5.0"],
    date: "2026-12-12",
    title: "Sample objects now come with pictures",
    summary:
      "The sample data you can load to try the app now includes images for its objects, so you can see how records, the Media page and the public website look with real pictures before adding your own collection. The live demo uses the same sample data.",
  },
  {
    versions: ["0.4.0", "0.3.0"],
    date: "2026-12-12",
    title: "Your own fields, eHive imports and a live demo",
    summary:
      "Admins can now add as many of their own fields as they need to objects, collections and stories, such as text, dates, numbers, pick lists and web links, and choose whether each one is public or kept private. Collections moving from eHive can bring their records and images across by matching their eHive report columns to the app's fields. A public demo also lets anyone try the app without installing it or signing up.",
  },
  {
    versions: ["0.2.0"],
    date: "2026-12-06",
    title: "Staff roster, stories and a security check",
    summary:
      "An optional staff roster helps you plan shifts for staff and volunteers, record when people are away, and send messages and reminders. A new Stories page gathers all your object stories in one place, and the public website can now search stories and switch between grid and table views. We also had the whole app reviewed for security and fixed every issue found.",
  },
  {
    versions: ["0.1.2"],
    date: "2026-12-05",
    title: "Clearer wording and credits",
    summary:
      "Small wording changes: the app now describes its workflows as inspired by the Spectrum collections standard, and credits The Collection Mgr - Lite Team as the copyright holder.",
  },
  {
    versions: ["0.1.1", "0.1.0"],
    date: "2026-12-04",
    title: "First release",
    summary:
      "The first ready to install version of Collection Manager Lite. It covers the everyday work of a small collection: cataloguing objects with photos, documents and stories, locations, loans in and out, stocktakes with phone scanning that works offline, barcode labels, CSV and JSON import and export, nightly backups and a public website built from the records you mark as Public. It runs as one Docker container with simple email sign in codes instead of passwords.",
  },
];
