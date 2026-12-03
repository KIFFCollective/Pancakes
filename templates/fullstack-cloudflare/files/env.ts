import { defineEnv, string } from "void/env";

// Typed server environment. Local values come from `.env` (`pnpm run env`),
// production values from `void secret put`.
export default defineEnv({
  APP_GREETING: string(),
});
