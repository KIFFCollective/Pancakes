import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";
import { voidSvelte } from "@void/svelte/plugin";

// The layout rules of docs/TECH_STACK.md section 4.
const noEntryPoints = {
  group: ["**/edge/*", "**/mcp/*", "**/routes/**"],
  message: "Services do not import from server/edge/, server/mcp/ or routes/.",
};
const noIO = {
  group: ["void", "void/**", "cloudflare:workers"],
  message: "server/services/plan/ has no I/O: take data as arguments instead.",
};

export default defineConfig({
  plugins: [voidPlugin(), voidSvelte()],
  fmt: {
    ignorePatterns: [
      "LICENSE.md",
      "AGENTS.md",
      "docs/TECH_STACK.md",
      ".agents/**",
      ".claude/**",
      "db/migrations/**",
      "dist/**",
    ],
  },
  lint: {
    // Naming plugins replaces Oxlint's default list, so the defaults are repeated here.
    plugins: ["typescript", "unicorn", "oxc", "import"],
    rules: { "import/no-cycle": ["error", { ignoreTypes: false }] },
    overrides: [
      // Void's generated `void/db` types import the schema, a cycle we cannot remove.
      { files: ["db/schema.ts"], rules: { "import/no-cycle": "off" } },
      {
        files: ["server/services/**"],
        rules: { "no-restricted-imports": ["error", { patterns: [noEntryPoints] }] },
      },
      // A later override replaces the rule's options, so plan/ repeats the one above.
      {
        files: ["server/services/plan/**"],
        rules: { "no-restricted-imports": ["error", { patterns: [noEntryPoints, noIO] }] },
      },
    ],
    // `vp check` type-checks .ts files only when both options are on.
    options: { typeAware: true, typeCheck: true },
  },
  test: { include: ["test/**/*.test.ts"] },
});
