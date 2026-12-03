import { getSettings, saveSetting } from "#lib/server/settings.ts";
import { syncLiveLink } from "#lib/server/site.ts";
import { fail } from "@sveltejs/kit";

export async function load() {
  const { website, branding, features } = await getSettings(
    "website",
    "branding",
    "features",
  );
  return { website, features, orgName: branding.orgName };
}

export const actions = {
  save: async ({ request, locals }) => {
    const form = await request.formData();
    const text = (k: string, max: number) =>
      String(form.get(k) ?? "")
        .trim()
        .slice(0, max);
    const siteUrl = text("siteUrl", 300).replace(/\/+$/, "");
    if (siteUrl) {
      try {
        const u = new URL(siteUrl);
        if (u.protocol !== "https:" && u.protocol !== "http:")
          throw new Error();
      } catch {
        return fail(400, {
          error:
            "Website address must start with https:// (for example https://collection.example.org).",
        });
      }
    }
    const featuredCount = Math.round(Number(form.get("featuredCount")));
    if (
      !Number.isFinite(featuredCount) ||
      featuredCount < 0 ||
      featuredCount > 48
    )
      return fail(400, { error: "Featured objects must be between 0 and 48." });
    const objectsPerPage = Math.round(Number(form.get("objectsPerPage")));
    if (
      !Number.isFinite(objectsPerPage) ||
      objectsPerPage < 12 ||
      objectsPerPage > 200
    )
      return fail(400, {
        error: "Objects per page must be between 12 and 200.",
      });
    await saveSetting(
      "website",
      {
        siteUrl,
        tagline: text("tagline", 200),
        introText: text("introText", 5000),
        aboutTitle: text("aboutTitle", 60) || "About",
        aboutText: text("aboutText", 20000),
        featuredCount,
        objectsPerPage,
        gridDensity:
          form.get("gridDensity") === "compact" ? "compact" : "comfortable",
        imagePosition: form.get("imagePosition") === "top" ? "top" : "left",
        showDisplayLocation: form.get("showDisplayLocation") === "on",
      },
      locals.user!.id,
    );
    // The website switches live in the features group, so other code keeps reading them there.
    const auto = String(form.get("autoPublish") ?? "off");
    await saveSetting(
      "features",
      {
        publicWebsite: form.get("publicWebsite") === "on",
        autoPublish:
          auto === "nightly" || auto === "after-changes" ? auto : "off",
        autoPublishDelayMinutes: Math.max(
          5,
          Math.min(
            1440,
            Number(form.get("autoPublishDelayMinutes") ?? 30) || 30,
          ),
        ),
        autoPublishHour: Math.max(
          0,
          Math.min(
            23,
            Math.round(Number(form.get("autoPublishHour") ?? 2)) || 0,
          ),
        ),
        builtSiteDownload: form.get("builtSiteDownload") === "on",
      },
      locals.user!.id,
    );
    // The website goes up or down with its switch.
    await syncLiveLink().catch((e) =>
      console.error("[website] live link:", e.message),
    );
    return {
      ok: "Website settings saved. Switches apply straight away; words and layout show after the next publish.",
    };
  },
};
