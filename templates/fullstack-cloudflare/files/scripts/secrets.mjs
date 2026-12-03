#!/usr/bin/env node
// Production secrets for this project, kept in Infisical and pushed to Cloudflare.
// Owned by the Pancakes template: `pancakes update` replaces this file.
// Node only, no dependencies. Never prints a secret value.
//
//   node scripts/secrets.mjs list              names stored for production
//   node scripts/secrets.mjs gen NAME [BYTES]  make a random key (default 32 bytes) and store it
//        --shared: store it in /shared for other apps as well, and link it here
//   node scripts/secrets.mjs link NAME         use the shared secret NAME from /shared
//   node scripts/secrets.mjs push              copy every stored value to the Worker
//                                              (`pnpm run deploy` runs this first)
//   node scripts/secrets.mjs hook              install the varlock leak-scan pre-commit hook
//
// Settings: package.json "secrets": { "project": "<infisical project id>",
//   "path": "/<folder>" (default "/" + package name), "env": "prod", "shared": "/shared" }.
// Credentials: INFISICAL_CLIENT_ID and INFISICAL_CLIENT_SECRET (a machine identity).
// INFISICAL_API_URL overrides https://app.infisical.com/api.

import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const NAME_RE = /^[A-Z][A-Z0-9_]*$/;
const API = (process.env.INFISICAL_API_URL || "https://app.infisical.com/api").replace(/\/$/, "");

function fail(message) {
  console.error(`secrets: ${message}`);
  process.exit(1);
}

function settings() {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const s = pkg.secrets ?? {};
  if (!s.project) fail('package.json needs "secrets": { "project": "<infisical project id>" }.');
  const name = String(pkg.name ?? "").replace(/^@[^/]+\//, "");
  return {
    project: s.project,
    path: s.path ?? `/${name}`,
    env: s.env ?? "prod",
    shared: s.shared ?? "/shared",
  };
}

// A Windows user variable set after this terminal started is not in process.env yet.
function credential(name) {
  if (process.env[name]) return process.env[name];
  if (process.platform === "win32") {
    try {
      const out = execFileSync("reg", ["query", "HKCU\\Environment", "/v", name], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      const m = out.match(new RegExp(`${name}\\s+REG_\\w+\\s+(.+)`));
      if (m) return m[1].trim();
    } catch {}
  }
  fail(`${name} is not set. See docs/TECH_STACK.md module 8.8 (per machine, once).`);
}

async function api(method, path, { token, query, body } = {}) {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {}
  return { ok: res.ok, status: res.status, data, message: data.message ?? text.slice(0, 200) };
}

async function login() {
  const r = await api("POST", "/v1/auth/universal-auth/login", {
    body: {
      clientId: credential("INFISICAL_CLIENT_ID"),
      clientSecret: credential("INFISICAL_CLIENT_SECRET"),
    },
  });
  if (!r.ok) fail(`Infisical login failed (${r.status}): ${r.message}`);
  return r.data.accessToken;
}

async function ensureFolder(token, s, path) {
  let parent = "/";
  for (const part of path.split("/").filter(Boolean)) {
    const r = await api("POST", "/v1/folders", {
      token,
      body: { workspaceId: s.project, environment: s.env, name: part, path: parent },
    });
    // An existing folder answers with an error; that is fine.
    if (!r.ok && r.status !== 400 && r.status !== 409) {
      fail(`could not create folder ${parent}${part} (${r.status}): ${r.message}`);
    }
    parent = `${parent === "/" ? "" : parent}/${part}`;
  }
}

async function listSecrets(token, s, path) {
  const r = await api("GET", "/v3/secrets/raw", {
    token,
    query: {
      workspaceId: s.project,
      environment: s.env,
      secretPath: path,
      expandSecretReferences: true,
      include_imports: true,
    },
  });
  if (r.status === 404) return [];
  if (!r.ok) fail(`could not read ${s.env}:${path} (${r.status}): ${r.message}`);
  return r.data.secrets ?? [];
}

async function createSecret(token, s, name, value, path = s.path) {
  const r = await api("POST", `/v3/secrets/raw/${encodeURIComponent(name)}`, {
    token,
    body: {
      workspaceId: s.project,
      environment: s.env,
      secretPath: path,
      secretValue: value,
      type: "shared",
    },
  });
  if (!r.ok) fail(`could not store ${name} (${r.status}): ${r.message}`);
}

async function linkShared(token, s, name) {
  const shared = await listSecrets(token, s, s.shared);
  if (!shared.some((x) => x.secretKey === name)) {
    fail(`${name} is not in Infisical ${s.env}:${s.shared}. Make it with: gen ${name} --shared`);
  }
  if ((await listSecrets(token, s, s.path)).some((x) => x.secretKey === name)) {
    console.log(`${name} already exists in Infisical ${s.env}:${s.path}; kept it.`);
    return;
  }
  await ensureFolder(token, s, s.path);
  const ref = `\${${s.env}${s.shared.replaceAll("/", ".").replace(/\.$/, "")}.${name}}`;
  await createSecret(token, s, name, ref);
  console.log(`${name} linked to ${s.env}:${s.shared}/${name}.`);
}

function checkName(name) {
  if (!name || !NAME_RE.test(name)) fail("give a NAME in capitals, digits and underscores.");
}

const argv = process.argv.slice(2);
const shared = argv.includes("--shared");
const [command, name, extra] = argv.filter((a) => a !== "--shared");
const s = command === "hook" ? null : settings();

if (command === "list") {
  const token = await login();
  const secrets = await listSecrets(token, s, s.path);
  if (secrets.length === 0) console.log(`No secrets in Infisical ${s.env}:${s.path}.`);
  for (const x of secrets) console.log(x.secretKey);
} else if (command === "gen") {
  checkName(name);
  const bytes = extra ? Number(extra) : 32;
  if (!Number.isInteger(bytes) || bytes < 16) fail("BYTES must be a whole number, 16 or more.");
  const token = await login();
  const where = shared ? s.shared : s.path;
  if ((await listSecrets(token, s, where)).some((x) => x.secretKey === name)) {
    console.log(`${name} already exists in Infisical ${s.env}:${where}; kept it.`);
  } else {
    await ensureFolder(token, s, where);
    await createSecret(token, s, name, randomBytes(bytes).toString("hex"), where);
    console.log(`${name} made (${bytes} bytes) and stored in Infisical ${s.env}:${where}.`);
  }
  if (shared) await linkShared(token, s, name);
  console.log("`pnpm run deploy` sends it to the Worker.");
} else if (command === "link") {
  checkName(name);
  await linkShared(await login(), s, name);
} else if (command === "hook") {
  // Leak guard: a git pre-commit hook that runs `varlock scan`, which refuses a commit
  // containing any resolved @sensitive value. Runs from postinstall; skipped outside git.
  const git = spawnSync("git", ["rev-parse", "--git-dir"], { stdio: "ignore" });
  if (git.status !== 0) process.exit(0);
  const args = ["exec", "varlock", "scan", "--install-hook"];
  const r =
    process.platform === "win32"
      ? spawnSync(`pnpm ${args.join(" ")}`, { stdio: "inherit", shell: true })
      : spawnSync("pnpm", args, { stdio: "inherit" });
  process.exit(r.status ?? 1);
} else if (command === "push") {
  const token = await login();
  const secrets = await listSecrets(token, s, s.path);
  if (secrets.length === 0) {
    console.log(`No secrets in Infisical ${s.env}:${s.path}; nothing to push.`);
    process.exit(0);
  }
  for (const x of secrets) {
    if (/\$\{[^}]+\}/.test(x.secretValue)) fail(`${x.secretKey} references a missing secret.`);
  }
  // One `void secret put` per value, read from stdin, so no value touches a file or an
  // argument list. (`void secret sync` is broken on Cloudflare at Void 1.12.2 and 1.13.0:
  // it calls `cf workers secrets bulk`, which the bundled cf CLI names `bulk-edit`.)
  for (const x of secrets) {
    const args = ["exec", "void", "secret", "put", x.secretKey];
    const options = { input: x.secretValue, stdio: ["pipe", "pipe", "pipe"], encoding: "utf8" };
    const r =
      process.platform === "win32"
        ? spawnSync(`pnpm ${args.join(" ")}`, { ...options, shell: true })
        : spawnSync("pnpm", args, options);
    if (r.status !== 0) {
      // Void's errors name the secret, never its value.
      console.error(`${r.stdout ?? ""}${r.stderr ?? ""}`.trim());
      fail(`could not set ${x.secretKey} on the Worker.`);
    }
    console.log(`${x.secretKey} set on the Worker.`);
  }
} else {
  console.log(
    readFileSync(new URL(import.meta.url), "utf8")
      .split("\n")
      .slice(1, 18)
      .join("\n"),
  );
  process.exit(command ? 1 : 0);
}
