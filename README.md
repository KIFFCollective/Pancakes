# Pancakes

Project templates for KIFF stacks, stacked in layers like pancakes.

At KIFF we build most projects on the same few tech stacks. Having the stack in place on
day one, with the docs and rules our coding agents need, makes everything after it go
faster. Pancakes makes a new project folder from a stack in one command, and later
brings template improvements into projects you already made.

Written by humans and AI, reviewed by humans and AI.

## Quick start

You need Node 24 or later, git and pnpm.

```sh
pnpm dlx github:KIFFCollective/Pancakes new fullstack-cloudflare my-app --title "My App"
cd my-app
pnpm run check && pnpm run build
git init && git add -A && git commit -m "Start from KIFF template"
```

Then fill in `docs/SPEC.md` and tell your agent "get started".

`new` writes the files, installs every dependency at its latest release, and runs the
stack's setup steps (for Full Stack Cloudflare: Void code generation, and `.env` from
the varlock schema). You get:

- `.gitignore`, `.gitattributes`, `.editorconfig` and the stack's config files
- `AGENTS.md` with the working rules for coding agents
- the docs set: `SPEC`, `roadmap/v1`, `DECISIONS`, `TODO`, `REFERENCES`, `ISSUES`,
  `STACK_NOTES` and the stack's `TECH_STACK.md`
- agent skills in `.agents/skills/` and `.claude/skills/`
- a small working page, API route, service and test
- a CI workflow running check, test and build on pull requests and pushes to main

No license is included; choosing one is on the project's TODO list.

## Stacks

| Stack | What is in it |
| --- | --- |
| `fullstack-cloudflare` | [Void](https://void.cloud) on Cloudflare Workers, Vite+ (Vitest, Oxlint, Oxfmt), Svelte 5, TypeScript 7, D1 with Drizzle, varlock for local dev secrets. Optional modules for auth, MCP, storage and more are described in its [TECH_STACK.md](stacks/fullstack-cloudflare/docs/TECH_STACK.md) |

`pnpm dlx github:KIFFCollective/Pancakes list` shows the current list.

## Keeping projects up to date

Each project records the template commit it came from in `.pancakes.json` (commit it).
When the template improves:

```sh
pnpm dlx github:KIFFCollective/Pancakes status   # what changed in the template
pnpm dlx github:KIFFCollective/Pancakes update   # merge it into this project
```

`update` does a three-way merge per file with `git merge-file`, so your own edits are
kept and only real clashes show up as normal `<<<<<<<` conflict markers. It refuses to
run with uncommitted changes, so `git diff` afterwards shows exactly what it did.

## Existing projects

Connect a project that was not made with Pancakes:

```sh
cd my-existing-app
pnpm dlx github:KIFFCollective/Pancakes adopt fullstack-cloudflare
```

`adopt` guesses the template variables from the project (package name, README heading,
compatibility date), then:

- adds the template files the project is missing (skills, `AGENTS.md` if it has none, `STACK_NOTES.md`)
- replaces the files the template owns (`docs/TECH_STACK.md` and the skills)
- leaves every other file alone, even where it differs. Those differences count as your
  own edits from then on, so later updates merge on top of them
- skips starter files such as the sample page and test

It lists the files that differ. `pancakes diff <file>` shows how; copy over what you
want, then commit.

A project whose Worker already has secrets set by hand moves to the Infisical flow
without losing them: follow "Moving an existing project to this flow" in module 8.8 of
`docs/TECH_STACK.md`. Nothing on the Worker is replaced until you confirm the value in
Infisical is the right one.

## Commands

| Command | Does |
| --- | --- |
| `pancakes list` | List the stacks |
| `pancakes new <stack> <folder>` | Create a project. `--title "My App"`, `--no-install` |
| `pancakes adopt <stack>` | Connect an existing project. `--title "My App"` |
| `pancakes diff [file...]` | Show how project files differ from the template |
| `pancakes status` | Show template changes since the project's recorded commit |
| `pancakes update` | Merge those changes into the project. `--force` allows a dirty tree |

All commands take `--source <git url or local path>` (or `PANCAKES_SOURCE`) and
`--ref <branch, tag or commit>`. A project made with `--ref` follows that branch on
`update`.

`pnpm dlx` caches a GitHub install for a day. Add `--config.dlx-cache-max-age=0` to pick
up a new version of Pancakes at once.

## Agent skills

Skills use the open [Agent Skills](https://agentskills.io) format, so any agent that
supports it can use them. Projects get a copy, refreshed by `update`:

| Skill | For |
| --- | --- |
| `newsecret` | Add a local dev secret or setting without asking anyone (varlock, Infisical) |
| `upgrade-deps` | Move dependencies to their latest working releases |
| `stack-note` | Record a finding that every project on the stack should know |
| `pancakes-update` | Pull template changes into the project |

`techstack` runs `pancakes new` for you. Install it once per machine with
`npx skills add KIFFCollective/Pancakes --skill techstack -g`, or copy `skills/techstack`
into your agent's skills folder.

## How the repo is laid out

| Path | What it is |
| --- | --- |
| `cli/pancakes.mjs` | The CLI. Node and git only, no dependencies |
| `templates/base/` | `AGENTS.md`, the docs set and shared skills. Every stack extends it |
| `templates/<stack>/` | `template.json` (what it extends, skills, dependencies, setup steps) and `files/` |
| `stacks/<stack>/docs/TECH_STACK.md` | The master stack doc, copied into projects as `docs/TECH_STACK.md` |
| `skills/` | Agent skills |

Dependencies are listed by name in `template.json`. `pancakes new` installs their latest
releases with `pnpm add`, which writes the versions into `package.json`, so the
template's `package.json` has empty dependency blocks on purpose. Keeping versions out of
the template means `update` never conflicts with a project's own versions.

`template.json` can also list `once` (starter files: `new` writes them, then the project
owns them and `update` leaves them alone) and `replace` (files the template owns:
`update` overwrites them instead of merging). Skills are always template-owned.

In `files/`, a path segment starting with `_` becomes a dot (`_gitignore` is
`.gitignore`), and placeholders such as `{{pancakes:title}}`, `{{pancakes:name}}` and
`{{pancakes:date}}` are filled in.

To add a stack, create `templates/<stack>/template.json` with `"extends": ["base"]`, put
its files in `templates/<stack>/files/`, and add a job for it in
`.github/workflows/template-check.yml`.

## Monthly upkeep

1. Projects write stack-wide findings to their `docs/STACK_NOTES.md` instead of editing
   their copy of `TECH_STACK.md`.
2. Merge those findings into `stacks/<stack>/docs/TECH_STACK.md` here and commit.
3. Run `pancakes update` in each project.

The `template-check` workflow builds a fresh project from each template at the latest
releases every month, on pull requests and on pushes to main, and fails if check, test or build breaks.

## Contributing

Ideas and fixes are welcome. Open an issue or a pull request.
