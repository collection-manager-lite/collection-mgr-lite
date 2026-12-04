// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// Scoped styles use :where() so they add no specificity: the craft layer (src/styles/craft.css)
// can then restyle sections with plain `body.craft ...` selectors.
// Tailwind 4 runs as a Vite plugin; its theme maps onto tokens.css (src/styles/tailwind.css).
// The contact function (api/contact.ts) is not served by `astro dev`; use `vercel dev` to try it.
export default defineConfig({
  scopedStyleStrategy: "where",
  // Every page is a folder (features/index.html) served at /features/.
  trailingSlash: "always",
  build: { format: "directory" },
  vite: {
    plugins: [tailwindcss()],
  },
});
