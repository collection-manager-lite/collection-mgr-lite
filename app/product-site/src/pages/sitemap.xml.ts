/** /sitemap.xml: every public page, with its trailing slash. Empty while product.url is a placeholder. */
import type { APIRoute } from "astro";
import { absolute, siteUrl } from "../lib/url";

const PAGES = ["/", "/features/", "/walkthroughs/", "/product/", "/specs/", "/licence/", "/about/", "/changelog/", "/contribute/", "/contact/", "/privacy/"];

export const GET: APIRoute = () => {
  if (!siteUrl) console.warn("\n[product-site] product.url is a placeholder (example.com): sitemap.xml lists no pages until you set it in src/site.config.ts.");
  const urls = siteUrl ? PAGES.map((path) => `  <url><loc>${absolute(path)}</loc></url>`) : ["  <!-- product.url in src/site.config.ts is still a placeholder. -->"];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
