import { defineHandler } from "void";
import { env } from "void/env";
import { greeting } from "../server/services/greeting.ts";

export const loader = defineHandler(() => ({ message: greeting(env.APP_GREETING) }));
