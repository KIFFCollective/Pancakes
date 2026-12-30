import { defineConfig } from "void/config";

export default defineConfig({
  worker: { compatibility_date: "{{pancakes:compatDate}}" },
  // State the traffic settings so deploys and `void secret put` agree (TECH_STACK trap 9.22).
  cloudflare: {
    // Before the first deploy, add `account_id` for your own Cloudflare account, so a
    // new machine or CI deploys to the same place (TECH_STACK section 8.9).
    name: "{{pancakes:name}}",
    workers_dev: true,
    preview_urls: false,
    routes: [],
  },
});
