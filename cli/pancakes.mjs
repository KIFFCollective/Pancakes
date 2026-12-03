#!/usr/bin/env node
// pancakes: create projects from KIFF tech stack templates and keep them up to date.
//
// Templates live in a git repository (this one). A project remembers which commit it
// was made from in `.pancakes.json`. `pancakes update` renders the template at that old commit
// and at the new one, then merges the template's changes into the project file by file
// with `git merge-file` (a three-way merge), the way react-native-git-upgrade did.
//
// No dependencies beyond Node and git.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_SOURCE = "https://github.com/KIFFCollective/Pancakes.git";
const STATE_FILE = ".pancakes.json";

// ---------------------------------------------------------------- small helpers

function fail(message) {
  console.error(`pancakes: ${message}`);
  process.exit(1);
}

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    encoding: options.binary ? "buffer" : "utf8",
    maxBuffer: 64 * 1024 * 1024,
    shell: options.shell ?? false,
    cwd: options.cwd,
    stdio: options.inherit ? "inherit" : "pipe",
  });
  if (result.error) throw result.error;
  if (!options.allowFail && result.status !== 0) {
    const err = options.binary ? String(result.stderr) : result.stderr;
    fail(`${cmd} ${args.join(" ")} failed:\n${err}`);
  }
  return result;
}

function git(repo, args, options = {}) {
  return run("git", ["-C", repo, ...args], options);
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--no-")) flags[arg.slice(5)] = false;
    else if (arg.startsWith("--")) {
      const [key, inline] = arg.slice(2).split("=", 2);
      if (inline !== undefined) flags[key] = inline;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) flags[key] = argv[++i];
      else flags[key] = true;
    } else positional.push(arg);
  }
  return { positional, flags };
}

// pnpm is a .cmd shim on Windows, which Node only starts through a shell. Package names
// come from our own template.json, so a plain joined command line is safe here.
function pnpm(args, options = {}) {
  const shell = process.platform === "win32";
  return shell
    ? run(["pnpm", ...args].join(" "), [], { ...options, shell: true })
    : run("pnpm", args, options);
}

function pnpmVersion() {
  const result = pnpm(["--version"], { allowFail: true });
  return result.status === 0 ? result.stdout.trim() : "latest";
}

function localDate(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86_400_000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0);
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ---------------------------------------------------------------- template source

// A source is a local git repository or a remote URL. Remote sources are cached as a
// bare clone under the user's cache folder, so old commits stay available for updates.
function openSource(source) {
  if (fs.existsSync(source)) {
    const repo = path.resolve(source);
    git(repo, ["rev-parse", "--git-dir"]);
    return { repo, defaultRef: "HEAD" };
  }
  const cacheRoot = path.join(
    process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache"),
    "pancakes",
  );
  const repo = path.join(cacheRoot, createHash("sha1").update(source).digest("hex").slice(0, 12));
  if (!fs.existsSync(repo)) {
    fs.mkdirSync(cacheRoot, { recursive: true });
    run("git", ["clone", "--bare", "--quiet", source, repo]);
  } else {
    git(repo, ["fetch", "--quiet", "--prune", "origin", "+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"]);
  }
  return { repo, defaultRef: "HEAD" };
}

function resolveRef(src, ref) {
  return git(src.repo, ["rev-parse", "--verify", `${ref || src.defaultRef}^{commit}`]).stdout.trim();
}

function listTree(src, sha, dir) {
  const out = git(src.repo, ["ls-tree", "-r", "-z", "--name-only", sha, "--", dir], {
    allowFail: true,
  }).stdout;
  return out.split("\0").filter(Boolean);
}

function readBlob(src, sha, file) {
  const result = git(src.repo, ["cat-file", "blob", `${sha}:${file}`], { binary: true, allowFail: true });
  return result.status === 0 ? result.stdout : null;
}

function readJson(src, sha, file) {
  const blob = readBlob(src, sha, file);
  if (!blob) fail(`${file} not found at ${sha.slice(0, 7)}`);
  return JSON.parse(blob.toString("utf8"));
}

function listStacks(src, sha) {
  return listTree(src, sha, "templates")
    .filter((f) => f.endsWith("/template.json"))
    .map((f) => f.split("/")[1]);
}

// ---------------------------------------------------------------- rendering

// Template file names cannot start with a dot in every tool that copies them, so a
// path segment starting with "_" becomes "." (`_gitignore` -> `.gitignore`).
function outputPath(relative) {
  return relative
    .split("/")
    .map((part) => (part.startsWith("_") ? `.${part.slice(1)}` : part))
    .join("/");
}

function substitute(buffer, vars) {
  if (isBinary(buffer)) return buffer;
  const text = buffer.toString("utf8").replace(/\{\{pancakes:([a-zA-Z]+)\}\}/g, (match, key) =>
    key in vars ? String(vars[key]) : match,
  );
  return Buffer.from(text, "utf8");
}

// A small glob: "**" matches across folders, "*" within one path segment.
function globToRegExp(glob) {
  const body = glob
    .split(/(\*\*\/|\*\*|\*)/)
    .map((part) => {
      if (part === "**/") return "(?:.*/)?";
      if (part === "**") return ".*";
      if (part === "*") return "[^/]*";
      return part.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${body}$`);
}

// Resolve a stack's layers, base first: ["base", "fullstack-cloudflare"].
function layerChain(src, sha, stack, seen = new Set()) {
  if (seen.has(stack)) fail(`template "${stack}" extends itself`);
  seen.add(stack);
  const config = readJson(src, sha, `templates/${stack}/template.json`);
  const parents = (config.extends || []).flatMap((parent) => layerChain(src, sha, parent, seen));
  return [...parents, { name: stack, config }];
}

// Render a stack at one commit into a Map of project path -> file contents.
function render(src, sha, stack, vars) {
  const files = new Map();
  const layers = layerChain(src, sha, stack);
  const skillDirs = layers.findLast((l) => l.config.skillDirs)?.config.skillDirs || [".agents/skills"];
  const skills = new Set();
  const meta = { dependencies: [], devDependencies: [], setup: [], next: [], once: [], replace: [] };

  for (const { name, config } of layers) {
    const prefix = `templates/${name}/files/`;
    for (const file of listTree(src, sha, prefix)) {
      files.set(outputPath(file.slice(prefix.length)), substitute(readBlob(src, sha, file), vars));
    }
    for (const [target, from] of Object.entries(config.include || {})) {
      const blob = readBlob(src, sha, from);
      if (!blob) fail(`template "${name}" includes missing file ${from}`);
      files.set(target, blob);
    }
    for (const skill of config.skills || []) skills.add(skill);
    for (const key of Object.keys(meta)) meta[key].push(...(config[key] || []));
  }

  for (const skill of skills) {
    const prefix = `skills/${skill}/`;
    const skillFiles = listTree(src, sha, prefix);
    if (skillFiles.length === 0) fail(`skill "${skill}" not found`);
    for (const file of skillFiles) {
      const blob = substitute(readBlob(src, sha, file), vars);
      for (const dir of skillDirs) files.set(`${dir}/${skill}/${file.slice(prefix.length)}`, blob);
    }
  }
  // "once" files are starter content: `new` writes them, then the project owns them.
  // `update` and `adopt` never touch them.
  const matching = (globs) => {
    const rules = globs.map(globToRegExp);
    return new Set([...files.keys()].filter((f) => rules.some((r) => r.test(f))));
  };
  const starter = matching(meta.once);
  // "replace" files (and every skill) belong to the template: projects do not edit them,
  // so `adopt` and `update` overwrite them instead of merging.
  const owned = matching([...meta.replace, ...skillDirs.map((dir) => `${dir}/**`)]);
  return { files, meta, starter, owned };
}

// ---------------------------------------------------------------- commands

function cmdList(flags) {
  const src = openSource(flags.source || process.env.PANCAKES_SOURCE || DEFAULT_SOURCE);
  const sha = resolveRef(src, flags.ref);
  for (const stack of listStacks(src, sha)) {
    const config = readJson(src, sha, `templates/${stack}/template.json`);
    if (config.hidden) continue;
    console.log(`${stack.padEnd(24)} ${config.description || ""}`);
  }
}

function cmdNew(positional, flags) {
  const [stack, target] = positional;
  if (!stack || !target) fail("usage: pancakes new <stack> <folder> [--title \"My App\"] [--no-install]");
  const dir = path.resolve(target);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) fail(`${dir} is not empty`);

  const source = flags.source || process.env.PANCAKES_SOURCE || DEFAULT_SOURCE;
  const src = openSource(source);
  const sha = resolveRef(src, flags.ref);
  if (!listStacks(src, sha).includes(stack)) {
    fail(`unknown stack "${stack}". Try: ${listStacks(src, sha).join(", ")}`);
  }

  const base = path.basename(dir);
  const vars = {
    name: flags.name || slugify(base),
    title: flags.title || base,
    date: localDate(),
    // workerd releases trail the calendar, and it refuses a compatibility date newer
    // than it knows, so start two weeks back.
    compatDate: localDate(-14),
    stack,
    pnpm: pnpmVersion(),
  };
  const { files, meta } = render(src, sha, stack, vars);

  for (const [file, contents] of files) {
    const out = path.join(dir, file);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, contents);
  }
  // A local source is stored as an absolute path so updates work from any folder.
  // `track` is the branch or tag that later updates follow (default: the source default branch).
  writeState(dir, {
    source: fs.existsSync(source) ? path.resolve(source) : source,
    ...(flags.ref ? { track: flags.ref } : {}),
    stack,
    ref: sha,
    vars,
  });
  console.log(`Created ${dir} from ${stack} at ${sha.slice(0, 7)} (${files.size} files).`);

  if (flags.install !== false) {
    // Dependencies are named without versions, so pnpm installs the latest releases
    // (TECH_STACK.md section 3, version policy).
    if (meta.dependencies.length) pnpm(["add", ...meta.dependencies], { cwd: dir, inherit: true });
    if (meta.devDependencies.length) pnpm(["add", "-D", ...meta.devDependencies], { cwd: dir, inherit: true });
    // pnpm add does not run the project's own postinstall, so templates list their
    // first-run steps (code generation, writing .env) under "setup".
    for (const step of meta.setup) {
      console.log(`
> ${step}`);
      run(step, [], { cwd: dir, inherit: true, shell: true });
    }
  }

  if (meta.next.length) {
    console.log("\nNext steps:");
    for (const step of meta.next) console.log(`  ${step}`);
  }
}

function readState(dir) {
  const file = path.join(dir, STATE_FILE);
  if (!fs.existsSync(file)) fail(`no ${STATE_FILE} in ${dir}. Was this project made with pancakes?`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeState(dir, state) {
  const body = {
    $comment: "Written by pancakes. `pancakes update` uses ref to merge template changes. Commit this file.",
    ...state,
  };
  fs.writeFileSync(path.join(dir, STATE_FILE), `${JSON.stringify(body, null, 2)}\n`);
}

function cmdStatus(flags) {
  const dir = path.resolve(flags.dir || ".");
  const state = readState(dir);
  const src = openSource(flags.source || state.source);
  const latest = resolveRef(src, flags.ref || state.track);
  if (latest === state.ref) {
    console.log(`Up to date with ${state.stack} at ${latest.slice(0, 7)}.`);
    return;
  }
  const log = git(src.repo, ["log", "--oneline", `${state.ref}..${latest}`, "--", "templates", "skills", "stacks"]).stdout.trim();
  console.log(`${state.stack}: project at ${state.ref.slice(0, 7)}, template at ${latest.slice(0, 7)}.`);
  console.log(log ? `Template changes since then:\n${log}` : "No template files changed.");
}

// Three-way merge one file. Returns { contents, conflicts }.
function mergeFile(current, base, next, labels) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pancakes-"));
  const [a, b, c] = ["current", "base", "next"].map((n) => path.join(tmp, n));
  fs.writeFileSync(a, current);
  fs.writeFileSync(b, base);
  fs.writeFileSync(c, next);
  const result = run("git", ["merge-file", "-p", "-L", labels[0], "-L", labels[1], "-L", labels[2], a, b, c], {
    binary: true,
    allowFail: true,
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (result.status < 0) fail(`git merge-file failed: ${result.stderr}`);
  return { contents: result.stdout, conflicts: result.status };
}

function cmdUpdate(flags) {
  const dir = path.resolve(flags.dir || ".");
  const state = readState(dir);

  // Refuse to touch uncommitted work, so `git diff` shows exactly what the update did.
  requireCleanTree(dir, flags);

  const src = openSource(flags.source || state.source);
  const next = resolveRef(src, flags.ref || state.track);
  if (next === state.ref) {
    console.log(`Already up to date with ${state.stack} at ${next.slice(0, 7)}.`);
    return;
  }

  const old = render(src, state.ref, state.stack, state.vars);
  const now = render(src, next, state.stack, state.vars);
  const labels = ["project", `template ${state.ref.slice(0, 7)}`, `template ${next.slice(0, 7)}`];
  const report = { updated: [], replaced: [], added: [], removed: [], conflicts: [], kept: [], skipped: [] };

  const paths = new Set([...old.files.keys(), ...now.files.keys()]);
  for (const file of [...paths].sort()) {
    const out = path.join(dir, file);
    const before = old.files.get(file);
    const after = now.files.get(file);
    const current = fs.existsSync(out) ? fs.readFileSync(out) : null;

    if (old.starter.has(file) || now.starter.has(file)) continue; // starter content, the project owns it
    if (before && after && before.equals(after)) continue; // the template did not change it

    if (!after) {
      // The template dropped this file. Delete it only if the project never changed it.
      if (current && before.equals(current)) {
        fs.rmSync(out);
        report.removed.push(file);
      } else if (current) report.kept.push(file);
      continue;
    }

    if (current === null) {
      if (before) {
        report.skipped.push(file); // the project deleted it on purpose
        continue;
      }
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, after);
      report.added.push(file);
      continue;
    }

    if (current.equals(after)) continue;
    if (now.owned.has(file)) {
      fs.writeFileSync(out, after);
      report.replaced.push(before && !current.equals(before) ? `${file} (local edits overwritten)` : file);
      continue;
    }
    if (isBinary(current) || isBinary(after)) {
      fs.writeFileSync(`${out}.pancakes-new`, after);
      report.conflicts.push(`${file} (binary; template version in ${file}.pancakes-new)`);
      continue;
    }

    const merged = mergeFile(current, before || Buffer.alloc(0), after, labels);
    fs.writeFileSync(out, merged.contents);
    if (merged.conflicts > 0) report.conflicts.push(`${file} (${merged.conflicts} conflict${merged.conflicts > 1 ? "s" : ""})`);
    else report.updated.push(file);
  }

  writeState(dir, { ...state, ref: next });

  console.log(`Updated ${state.stack} from ${state.ref.slice(0, 7)} to ${next.slice(0, 7)}.`);
  printList("Merged", report.updated);
  printList("Replaced (owned by the template)", report.replaced);
  printList("Added", report.added);
  printList("Removed (unchanged locally)", report.removed);
  printList("Dropped by the template but changed locally, kept", report.kept);
  printList("Deleted locally, left deleted", report.skipped);
  printList("CONFLICTS, resolve the <<<<<<< markers", report.conflicts);
  printMissingDependencies(dir, now.meta);
  if (report.conflicts.length) process.exitCode = 2;
}

function requireCleanTree(dir, flags) {
  const inRepo = run("git", ["-C", dir, "rev-parse", "--is-inside-work-tree"], { allowFail: true }).status === 0;
  if (!inRepo || flags.force) return;
  const dirty = git(dir, ["status", "--porcelain"]).stdout.trim();
  if (dirty) fail("the project has uncommitted changes. Commit or stash them first (or pass --force).");
}

function printList(title, items) {
  if (items.length) console.log(`\n${title}:\n${items.map((item) => `  ${item}`).join("\n")}`);
}

// Template dependencies the project's package.json does not list yet.
function printMissingDependencies(dir, meta) {
  const pkgFile = path.join(dir, "package.json");
  if (!fs.existsSync(pkgFile)) return;
  // After a merge with conflicts, package.json holds <<<<<<< markers and is not JSON.
  // The conflict list is already printed; check dependencies on the next update.
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
  } catch {
    console.log("\npackage.json is not valid JSON (conflicts?); dependencies not checked.");
    return;
  }
  const has = (name) => Boolean(pkg.dependencies?.[name] || pkg.devDependencies?.[name]);
  const deps = meta.dependencies.filter((name) => !has(name));
  const devDeps = meta.devDependencies.filter((name) => !has(name));
  if (deps.length) console.log(`\nTemplate dependencies missing: pnpm add ${deps.join(" ")}`);
  if (devDeps.length) console.log(`Template dev dependencies missing: pnpm add -D ${devDeps.join(" ")}`);
}

// Guess template variables from an existing project, so rendered files match it.
function inferVars(dir, stack, flags) {
  const read = (file) => {
    const full = path.join(dir, file);
    return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
  };
  const pkg = read("package.json") ? JSON.parse(read("package.json")) : {};
  const heading = read("README.md").match(/^#\s+(.+)$/m)?.[1]?.trim();
  const compat = read("void.config.ts").match(/compatibility_date:\s*["'](\d{4}-\d{2}-\d{2})["']/)?.[1];
  const pnpmField = String(pkg.packageManager || "").match(/^pnpm@(.+)$/)?.[1];
  return {
    name: flags.name || pkg.name || slugify(path.basename(dir)),
    title: flags.title || heading || pkg.name || path.basename(dir),
    date: localDate(),
    compatDate: compat || localDate(-14),
    stack,
    pnpm: pnpmField || pnpmVersion(),
  };
}

// Connect an existing project to a stack template. Adds the template files the project
// is missing and records the template commit. Files that exist in both are left alone:
// from now on their differences count as local edits, so later updates merge on top.
function cmdAdopt(positional, flags) {
  const [stack] = positional;
  if (!stack) fail('usage: pancakes adopt <stack> [--dir <project>] [--title "My App"]');
  const dir = path.resolve(flags.dir || ".");
  if (fs.existsSync(path.join(dir, STATE_FILE))) fail(`${STATE_FILE} already exists; use "pancakes update".`);
  requireCleanTree(dir, flags);

  const source = flags.source || process.env.PANCAKES_SOURCE || DEFAULT_SOURCE;
  const src = openSource(source);
  const sha = resolveRef(src, flags.ref);
  if (!listStacks(src, sha).includes(stack)) {
    fail(`unknown stack "${stack}". Try: ${listStacks(src, sha).join(", ")}`);
  }

  const vars = inferVars(dir, stack, flags);
  const { files, meta, starter, owned } = render(src, sha, stack, vars);
  const added = [];
  const replaced = [];
  const differs = [];
  const starterSkipped = [];
  let same = 0;

  for (const file of [...files.keys()].sort()) {
    const out = path.join(dir, file);
    const exists = fs.existsSync(out);
    const write = () => {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, files.get(file));
    };
    if (starter.has(file)) {
      if (!exists) starterSkipped.push(file);
    } else if (!exists) {
      write();
      added.push(file);
    } else if (fs.readFileSync(out).equals(files.get(file))) same++;
    else if (owned.has(file)) {
      write();
      replaced.push(file);
    } else differs.push(file);
  }

  writeState(dir, {
    source: fs.existsSync(source) ? path.resolve(source) : source,
    ...(flags.ref ? { track: flags.ref } : {}),
    stack,
    ref: sha,
    vars,
  });

  console.log(`Adopted ${stack} at ${sha.slice(0, 7)} as "${vars.title}". Files already matching: ${same}.`);
  printList("Added", added);
  printList("Replaced (owned by the template; see git diff)", replaced);
  printList("Differ from the template (kept yours; compare with: pancakes diff <file>)", differs);
  printList("Starter files not added (new projects get these; yours are your own)", starterSkipped);
  printMissingDependencies(dir, meta);
  console.log(`\nCheck the guessed variables in ${STATE_FILE}, review with git status and git diff, then commit.`);
}

// Show how project files differ from the template at the project's recorded commit.
function cmdDiff(positional, flags) {
  const dir = path.resolve(flags.dir || ".");
  const state = readState(dir);
  const src = openSource(flags.source || state.source);
  const { files, starter } = render(src, state.ref, state.stack, state.vars);
  const wanted = positional.length
    ? positional.map((file) => file.replaceAll("\\", "/"))
    : [...files.keys()].filter((file) => !starter.has(file)).sort();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pancakes-diff-"));
  let differences = 0;

  for (const file of wanted) {
    const template = files.get(file);
    const out = path.join(dir, file);
    if (!template) {
      console.log(`${file}: not in the template`);
    } else if (!fs.existsSync(out)) {
      console.log(`${file}: missing in the project`);
      differences++;
    } else if (!fs.readFileSync(out).equals(template)) {
      const copy = path.join(tmp, file);
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      fs.writeFileSync(copy, template);
      const color = process.stdout.isTTY ? "always" : "never";
      const result = run("git", ["diff", "--no-index", "--no-prefix", `--color=${color}`, copy, out], { allowFail: true });
      // Drop git's header lines, which show the temporary path.
      const body = result.stdout.split("\n").slice(4).join("\n");
      process.stdout.write(`\n=== ${file} (- template ${state.ref.slice(0, 7)}, + project)\n${body}`);
      differences++;
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!differences) console.log("No differences from the template.");
}

// ---------------------------------------------------------------- main

const HELP = `pancakes: KIFF tech stack templates

  pancakes list                          list the stacks
  pancakes new <stack> <folder>          create a project folder
      --title "My App"   display name (default: folder name)
      --no-install       skip pnpm add (dependencies install at their latest)
  pancakes adopt <stack>                 connect an existing project to a stack
      --title "My App"   display name (default: README heading or package name)
  pancakes diff [file...]                compare project files with the template
  pancakes status                        show template changes since the project's ref
  pancakes update                        merge template changes into this project
      --force            allow uncommitted changes

  Common: --source <git url or local repo> (or PANCAKES_SOURCE), --ref <branch/tag/sha>`;

const [command, ...rest] = process.argv.slice(2);
const { positional, flags } = parseArgs(rest);
switch (command) {
  case "list":
    cmdList(flags);
    break;
  case "new":
    cmdNew(positional, flags);
    break;
  case "adopt":
    cmdAdopt(positional, flags);
    break;
  case "diff":
    cmdDiff(positional, flags);
    break;
  case "status":
    cmdStatus(flags);
    break;
  case "update":
    cmdUpdate(flags);
    break;
  default:
    console.log(HELP);
    if (command && command !== "help" && command !== "--help") process.exitCode = 1;
}
