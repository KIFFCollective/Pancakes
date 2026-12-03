---
name: newsecret
description: Add a secret or config value (session key, signing or encryption key, shared token, API key) for development and production, and deploy it, without asking the maintainer. Use when code needs a new environment variable, a secret is missing, `.env` fails to load, or `void deploy` reports a missing key.
---

# Add a secret

You make, store and deploy secrets yourself. Ask the maintainer only for a value a person
has to fetch from another service (OAuth client credentials, a provider API key). Never
print a secret value. Background: `docs/TECH_STACK.md` module 8.8.

Infisical (project in `package.json` under `"secrets"`) holds every production value:
this app's folder is `/<package name>`, values shared between apps are in `/shared`.

## 1. Decide which kind it is

- **The project makes it** (session secret, signing key, encryption key, webhook secret):
  steps 2 and 3.
- **A token two KIFF apps share**: steps 2 and 4.
- **A credential from an outside service** (OAuth client, provider API key): step 5.
- **A plain setting, not secret** (port, flag, email address): a literal with
  `@sensitive=false` in `env/.env.schema`, and a default in `env.ts` or a value in
  Infisical for production.

## 2. Development value

Add to `env/.env.schema`, with a comment saying what it is for:

```env
# Signs session cookies in local development.
APP_SESSION_SECRET=cache(randomHex(32, bytes=true))
```

`randomHex(n)` counts characters unless you pass `bytes=true`; `randomHex(32, bytes=true)`
is 32 bytes (256 bits), right for any key. `cache(...)` keeps it stable on this machine.

## 3. Production value

```sh
pnpm run secrets gen APP_SESSION_SECRET      # 32 bytes; pass a second number for more
```

It is stored in Infisical (that is the backup) and kept if it already exists, so an
encryption key is never replaced by accident. Go to step 6.

## 4. Token shared with another KIFF app

- If `pnpm run secrets link NAME` succeeds, it is linked. Go to step 6.
- If it says the name is not in `/shared`, nobody has made it yet: run
  `pnpm run secrets gen NAME --shared`, which stores it in `/shared` and links it here.
  The other app then runs `secrets link NAME`.
- For development, read it from Infisical `dev:/shared` (module 8.8, "Reading Infisical
  values in development"), or generate a dev value as in step 2 if the other app is not
  running locally.

## 5. Outside credential

1. `pnpm run secrets list` shows what is stored for production. For development values,
   see module 8.8, "Reading Infisical values in development".
2. If it is missing, ask the maintainer in one line, naming the key, where to get it, and
   where to put it: Infisical `prod:/<app>/NAME` (and `dev:/<app>/NAME` for a test key),
   or `/shared` if other apps use it too. Carry on with other work meanwhile. When they
   say it is in, continue.

## 6. Wire it up and deploy

1. Add the variable to `env.ts` (`defineEnv`) so the server sees it with a type.
2. Check it resolves: `pnpm exec varlock load --agent` shows which item is wrong, if any.
   It shows each secret's first two characters, so do not paste its output elsewhere.
3. Restart `pnpm run dev` (`varlock run -- vp dev`); values are read at start.
4. Deploy with `pnpm run deploy`, which pushes every Infisical value to the Worker and
   then runs `void deploy`. A new required key in `env.ts` blocks `void deploy` until it
   is pushed, so never deploy with plain `void deploy` after adding one.

## If something is missing

- `INFISICAL_CLIENT_ID is not set`: the machine is not set up. Ask the maintainer to
  follow module 8.8, "Per machine, once".
- `Not logged in` from Void: the project is not connected to Cloudflare. Ask the
  maintainer to run `npx void connect --platform cloudflare` once.
- A key in an encryption role should not be rotated without a plan to re-encrypt the
  data it protects. Mention that in the change that adds it.
