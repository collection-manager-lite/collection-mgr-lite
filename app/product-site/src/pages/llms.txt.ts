/** /llms.txt: a plain summary for language models (llmstxt.org). */
import type { APIRoute } from "astro";
import { absolute as url } from "../lib/url";
import { site } from "../site.config";
import { capacity, n } from "../data/capacity";
import { DEMO_URL, REPO_URL } from "../data/nav";
import { changelog } from "../data/changelog";

export const GET: APIRoute = () => {
  const body = `# ${site.product.name}

> ${site.product.description}

Free and open source (GNU AGPL v3). Collection management with workflows inspired by Spectrum 5.1 (not a Spectrum Compliant system), digital asset management, a static public website and a read only open API with IIIF and Dublin Core. One Docker container. About ${n(capacity.comfortableObjects)} objects with every page under ${capacity.fastSeconds} s on ${capacity.server.cpus} vCPUs and ${capacity.server.ramGb} GB (measured ${capacity.measured}).

## Pages

- [Home](${url("/")})
- [Features](${url("/features/")})
- [Walkthroughs](${url("/walkthroughs/")}): short narrated and captioned videos of the staff app, with a text version of each
- [Product info](${url("/product/")})
- [Licence](${url("/licence/")})
- [About](${url("/about/")})
- [Changelog](${url("/changelog/")}): what changed in each release${changelog[0] ? `; latest is ${changelog[0].versions[0]} (${changelog[0].date}), ${changelog[0].title}` : ""}
- [Contribute](${url("/contribute/")}): how to report a problem, suggest a feature or send a code change
- [Source code on GitHub](${REPO_URL}): AGPL-3.0-only
- [Contact](${url("/contact/")})
- [Live demo of the staff app](${DEMO_URL}): press Try the demo; no account needed, resets every night
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
