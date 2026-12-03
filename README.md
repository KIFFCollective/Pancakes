# KIFF TechStacks

As we started our Journey at KIFF, we got really tight on our tech stacks.

Having the right tech stack in place at the start of a project, really helps with Agents and our development.

## Disclaimer

We're learning, these should probably be Skills or Plugins or whatever the latest buzz word is. For now writing them here will do.

Please open an issue, if you have a proposal to improve this or help. Eventually we'll setup a cli or a template thing... or something.

### AI

Written by Humans & AI, reviewed by Humans & AI.


## Stacks

### Full Stack Cloudflare

We generated this document a few days after the first release of Void dropped. 

Features:
- Void
- Vite+ and ViTest
- Svelte
- TypeScript

### Using

Create a project folder, ready for `git init`, with the `pancakes` CLI (Node 24+, git and pnpm;
no other dependencies):

```sh
pnpm dlx github:KIFFCollective/TechStacks list
pnpm dlx github:KIFFCollective/TechStacks new fullstack-cloudflare my-app --title "My App"
```

It renders the template layers (`templates/base` plus the stack), installs every
dependency at its latest release, runs the stack's setup steps, and records the template
commit in `.pancakes.json`.

Later, pull template improvements into the project. `update` does a three-way merge per
file with `git merge-file`, so local edits survive and real clashes show as normal
conflict markers:

```sh
pnpm dlx github:KIFFCollective/TechStacks status
pnpm dlx github:KIFFCollective/TechStacks update
```

Use `--source <path>` (or `PANCAKES_SOURCE`) to work from a local checkout of this repo.
To use a branch, pass it twice: `pnpm dlx github:KIFFCollective/TechStacks#<branch> new ... --ref <branch>`;
the project then follows that branch on `update`. `pnpm dlx` caches a GitHub install for a
day, so add `--config.dlx-cache-max-age=0` to pick up CLI changes at once.

## Layout

| Path | What it is |
| --- | --- |
| `cli/pancakes.mjs` | The CLI: `list`, `new`, `status`, `update` |
| `templates/base/` | Docs set, `CLAUDE.md`, shared skills. Every stack extends it |
| `templates/<stack>/` | `template.json` (extends, skills, dependencies, setup steps) and `files/` |
| `stacks/<stack>/docs/TECH_STACK.md` | The master stack doc, copied into each project as `docs/TECH_STACK.md` |
| `skills/` | Agent Skills (`SKILL.md`), copied into projects under `.agents/skills/` and `.claude/skills/` |

In `files/`, a path segment starting with `_` becomes a dot (`_gitignore` is
`.gitignore`), and `{{pancakes:title}}`, `{{pancakes:name}}`, `{{pancakes:date}}` are filled in.

The `techstack` skill drives `pancakes new` from any agent. Install it once per machine with
`npx skills add KIFFCollective/TechStacks --skill techstack -g`, or copy
`skills/techstack` into your agent's skills folder.

## Monthly upkeep

1. Projects record stack-wide findings in their `docs/STACK_NOTES.md`.
2. Merge those into `stacks/<stack>/docs/TECH_STACK.md` here and commit.
3. Run `pancakes update` in each project.

The `template-check` workflow builds a fresh project from the template every month at the
latest releases and fails if check, test or build breaks.
