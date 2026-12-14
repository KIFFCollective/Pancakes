# Working agreement for coding agents

Project: {{pancakes:title}}. Read `docs/SPEC.md` first, then the roadmap file the
maintainer names. Check `docs/TODO.md` for open items flagged **[Agent]** or **[Operator]**.

If the maintainer says "get started", read `docs/roadmap/v1.md` and see where we are.

Run `pnpm check` to type-check, lint and test in one command, instead of running each tool separately.

## Where things live

- `docs/SPEC.md`: the stable contract. Project deltas from the stack are in section 12.
- `docs/TECH_STACK.md`: the shared KIFF stack: tools, conventions, commands and known
  traps. Managed by pancakes (`.pancakes.json`); do not edit it here. Record stack
  findings in `docs/STACK_NOTES.md` instead (stack-note skill).
- `docs/roadmap/v1.md`: milestones and checklists.
- `docs/DECISIONS.md`: one entry per non-obvious choice, newest at the bottom.
- `docs/TODO.md`: open work, flagged [Operator] (needs the maintainer) or [Agent].
- `docs/REFERENCES.md`, `docs/ISSUES.md`: sources, and upstream bugs being tracked.
- `.agents/skills/`: task guides (new secret, upgrade dependencies, stack notes, update
  from the template).

## Session rules

- One milestone per session. Do not build ahead.
- Before writing code, restate the plan in under 10 lines and list the VERIFY items
  you will check. Wait for a go-ahead if a decision from SPEC section 15 is involved.
- Use the latest release of every dependency that works with the project, with caret
  ranges and a committed lockfile. Pin an exact version only for a hold recorded in
  `docs/DECISIONS.md`, with an [Agent] TODO to lift it (TECH_STACK section 3, version
  policy).
- Read the framework's own docs before using one of its features; `docs/TECH_STACK.md`
  says where they are. If the docs and SPEC disagree, trust the docs and report the
  difference.

## Style

- Simple and readable beats clever and fast. Code should read like a good tutorial:
  small functions, clear names, comments that explain why. No jokes in comments.
- Business logic lives in one service layer (see `docs/TECH_STACK.md`). Entry points
  such as pages, routes and scheduled jobs stay thin. Before adding a file, read "Where
  new code goes" in `docs/TECH_STACK.md`.
- When simplicity and correctness conflict, flag the tradeoff in a comment and in your
  reply. Never silently pick either side.

## Safety

- Never commit credentials. Never print or log secret values, and never echo them in
  tool results.
- You make, store and deploy secrets yourself, for development and production. Follow
  the newsecret skill and `docs/TECH_STACK.md`. Do not ask the maintainer for a value
  you can generate.
- Ask the maintainer only for a credential a person must fetch from another service
  (OAuth client, provider API key), or for a backup of a value already in production.
  Never generate a replacement for a production value that already exists.
- Deploy only with the project's deploy command (see `docs/TECH_STACK.md`). A deploy can
  also apply database migrations, so review and commit each one first.

## End of session

- Update `docs/DECISIONS.md`, tick the milestone checklist, and update `docs/TODO.md`.
  Add stack-wide findings to `docs/STACK_NOTES.md`. Summarize what is done, what is
  blocked, and what you recommend next.
