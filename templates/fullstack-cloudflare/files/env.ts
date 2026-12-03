import { defineEnv, string } from "void/env";

// Typed server environment. Local values come from env/.env.schema through varlock.
// Production values live in Infisical and reach the Worker with `pnpm run deploy`
// (scripts/secrets.mjs push). See the newsecret skill.
export default defineEnv({
  APP_GREETING: string(),
});
