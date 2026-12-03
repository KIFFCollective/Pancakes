---
name: newsecret
description: Add a local development secret or config value (session key, signing key, API token) with varlock and Infisical, without asking the maintainer. Use when code needs a new environment variable, a secret is missing, or `.env` fails to load.
---

# Add a local development secret

Development values are yours to create. Never stop to ask the maintainer for one, and
never print a secret value. Production secrets are the maintainer's (`void secret`);
do not set them. Background: `docs/TECH_STACK.md` module 8.8.

## 1. Decide which kind it is

- **The project makes it** (session secret, signing key, webhook secret for local
  testing, a local password): generate it with varlock. Go to step 2.
- **A real outside key** (third-party API token, test key from a provider): it lives in
  Infisical. Go to step 3.
- **A plain setting, not secret** (port, feature flag, email address): add it with
  `@sensitive=false` and a literal value.

## 2. Generated value

Add to `env/.env.schema`, with a comment saying what it is for:

```env
# Signs session cookies in local development.
APP_SESSION_SECRET=cache(randomHex(32, bytes=true))
```

`cache(...)` keeps the value stable on this machine across reruns. `randomHex(n)` counts
characters unless you pass `bytes=true`, so `randomHex(32, bytes=true)` gives 32 bytes
(256 bits), right for any key. Then go to step 4.

## 3. Outside key from Infisical

1. Check the key exists (lists names only):
   ```powershell
   $env:INFISICAL_TOKEN = infisical login --method=universal-auth --client-id $env:INFISICAL_CLIENT_ID --client-secret $env:INFISICAL_CLIENT_SECRET --plain --silent
   infisical secrets-manager secrets get --env dev --projectId <id> --path / --recursive -o json --silent | ConvertFrom-Json | ForEach-Object secretKey
   ```
   If `infisical` or the variables are missing, the machine is not set up: add an
   [Operator] TODO pointing at TECH_STACK module 8.8 ("Per machine, once") and stop
   this step.
2. If the key is missing and you cannot get it yourself, add an [Operator] TODO naming
   the key and where to get it. Use a generated placeholder (step 2) meanwhile only if
   the code can run without the real service.
3. If the schema has no `@plugin(@varlock/infisical-plugin)` block yet, add it from
   module 8.8 and run `pnpm add -D @varlock/infisical-plugin`.
4. Declare the key: `STRIPE_TEST_KEY=infisical()`.

## 4. Wire it up

1. Add the variable to `env.ts` (`defineEnv`) so the server sees it with a type.
2. Run `pnpm run env` to rewrite `.env`. If it fails, `pnpm exec varlock load --agent`
   shows which item is wrong. It hides values but shows each secret's first two
   characters, so do not paste its output elsewhere.
3. Restart `vp dev` (Void reads `.env` only at start).
4. Add an [Operator] TODO for production in the same change: "Set NAME with
   `void secret put NAME` before the next deploy". This is required, not a reminder:
   once `env.ts` lists a required key, `void deploy` refuses to run until it is set.
5. If the value encrypts stored data, say so in the TODO: the operator must generate it
   once, back it up (Infisical prod or a password manager) before setting it, and never
   rotate it without re-encrypting. A lost key means the stored data is unreadable.
