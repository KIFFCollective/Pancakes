import { defineConfig } from "void/config";

export default defineConfig({
  worker: { compatibility_date: "{{pancakes:compatDate}}" },
  // State the traffic settings so deploys and `void secret put` agree (TECH_STACK trap 9.22).
  cloudflare: {
    name: "{{pancakes:name}}",
    workers_dev: true,
    preview_urls: false,
    routes: [],
  },
});
