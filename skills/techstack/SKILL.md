---
name: techstack
description: Create a new project folder from a KIFF tech stack template (for example the Full Stack Cloudflare stack), ready to git init. Use when the user asks to start, scaffold or set up a new project on a KIFF stack, or runs /techstack.
---

# Create a project from a KIFF stack

The `pancakes` CLI renders the template; do not copy files by hand.

1. List the stacks: `pnpm dlx github:KIFFCollective/TechStacks list`.
2. Pick the stack the user named (for "cloudflare full stack" that is
   `fullstack-cloudflare`) and a folder. Keep the folder path short on Windows
   (TECH_STACK trap 9.32). Ask for a display title if the user gave none; the folder
   name is the default.
3. Create it:
   ```sh
   pnpm dlx github:KIFFCollective/TechStacks new fullstack-cloudflare <folder> --title "<Title>"
   ```
   It writes the files, then installs every dependency at its latest release.
4. Run the "Next steps" it prints: `pnpm run env`, then `pnpm run check`, `pnpm test`
   and `pnpm run build`. Report any failure in full.
5. Leave `git init` to the user unless they asked for it.
