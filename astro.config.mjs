import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://job.nandan.fyi",
  output: "server",
  // Pages load as you point at a link, so moving around feels instant.
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  adapter: cloudflare(),
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
});
