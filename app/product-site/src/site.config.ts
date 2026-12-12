/**
 * The product site's settings: product, look, calls to action, where the contact form sends,
 * analytics, SEO and the details the privacy page names. Checked at build time against
 * src/config/schema.ts; an invalid value fails with E_CONFIG.
 * Values in {{DOUBLE_BRACES}} are placeholders to replace before launch.
 *
 * Words that change often live in src/data/: capacity figures (capacity.ts), the carousel
 * screenshots (screens.ts) and the product facts (product.ts).
 */
import { loadConfig } from "./config/schema.js";
import { DEMO_URL } from "./data/nav.js";

export const site = loadConfig({
  product: {
    name: "Collection Manager Lite",
    description: "Free, open source collection management for small and medium museums, councils and private collections.",
    // The site's real address once it is hosted (canonical links, sitemap, social image).
    url: "https://collection-mgr.dat3.app",
  },

  // ocean is retuned to the staff app's teal blue (src/styles/presets.css).
  brand: { preset: "ocean", theme: "system", themeToggle: true, fonts: "geometric" },

  layout: "product",

  cta: {
    // The live demo opens in a new tab; visitors press Try the demo there, no account needed.
    primary: { type: "demo", label: "Try the demo", provider: "link", url: DEMO_URL },
    secondary: { type: "link", label: "Explore the features", href: "/features/" },
  },

  leads: {
    // The contact form posts to the site's own function (server/contact.ts, served at
    // /api/contact), which emails each message through the SMTP server named in the host's
    // environment variables (see README.md). Until those are set it answers "not connected".
    provider: { id: "smtp", endpoint: "/api/contact" },
    consent: "notice",
    consentText: "We only use your details to reply to you.",
    successPath: "/thanks/",
    doubleOptIn: false,
    attribution: "url-only",
    referrals: { enabled: false },
    counter: { enabled: false },
  },

  pricing: { mode: "off" },

  // Cookieless options: plausible, umami, fathom, cloudflare.
  analytics: { provider: { id: "none" }, respectDoNotTrack: true },

  seo: { title: "Collection Manager Lite: free collection management for small museums", ogImage: "/og-default.png", locale: "en-AU" },

  // The site is built on the MIT licensed Smoketest theme by ShipThemes; the footer credits it.
  credit: true,

  legal: {
    companyName: "The Collection Mgr - Lite Team",
    contactEmail: "collection-mgr@dat3.app",
    country: "Australia",
    effectiveDate: "2026-12-04",
    hosting: "vercel",
  },
});
