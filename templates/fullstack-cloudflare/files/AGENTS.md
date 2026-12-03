# Working agreement for coding agents

Project: {{pancakes:title}}. Read `docs/SPEC.md` first, then the roadmap file the
maintainer names. Check `docs/TODO.md` for open items flagged **[Agent]** or **[Operator]**.

If the maintainer says "get started", read `docs/roadmap/v1.md` and see where we are.

## Where things live

- `docs/SPEC.md`: the stable contract. Project deltas from the stack are in section 12.
- `docs/TECH_STACK.md`: the shared KIFF stack. Managed by `pancakes update`; do not edit it
  here. Record stack findings in `docs/STACK_NOTES.md` instead (stack-note skill).
- `docs/roadmap/v1.md`: milestones and checklists.
- `docs/DECISIONS.md`: one entry per non-obvious choice, newest at the bottom.
- `docs/TODO.md`: open work, flagged [Operator] (needs the maintainer) or [Agent].
- `docs/REFERENCES.md`, `docs/ISSUES.md`: sources, and upstream bugs being tracked.
- `env/.env.schema`: local development values (varlock).
- `.agents/skills/`: task guides (new secret, upgrade dependencies, stack notes).

## Session rules

- One milestone per session. Do not build ahead.
- Before writing code, restate the plan in under 10 lines and list the VERIFY items
  you will check. Wait for a go-ahead if a decision from SPEC section 15 is involved.
- Use the latest release of every dependency that works with the project, with caret
  ranges. Never pin a version without a reason recorded in `docs/DECISIONS.md` and an
  [Agent] TODO to lift it (TECH_STACK section 3, version policy).
- Read the relevant Void guide page (https://void.cloud/guide/, or the version-matched
  copy in `node_modules/void/docs/`) before using any Void feature. If the docs and
  SPEC disagree, trust the docs and report the difference.

## Style

- Simple and readable beats clever and fast. Code should read like a good tutorial:
  small functions, clear names, comments that explain why. No jokes in comments.
- Business logic lives in `server/services/`. Pages, routes and crons stay thin.
- When simplicity and correctness conflict, flag the tradeoff in a comment and in your
  reply. Never silently pick either side.

## Safety

- Never commit credentials. Never print or log secret values.
- Local development values are yours to create (TECH_STACK module 8.8, newsecret skill).
  Add a new one to `env/.env.schema` as `cache(randomHex(32))`, or as `infisical()` for a
  real outside key, then run `pnpm run env`. Do not ask the maintainer for a
  development secret.
- Production secrets belong to the maintainer. Do not run `void secret` or `void deploy`;
  list what is needed in `docs/TODO.md` as [Operator].

## End of session

- Update `docs/DECISIONS.md`, tick the milestone checklist, and update `docs/TODO.md`.
  Add stack-wide findings to `docs/STACK_NOTES.md`. Summarize what is done, what is
  blocked, and what you recommend next.
