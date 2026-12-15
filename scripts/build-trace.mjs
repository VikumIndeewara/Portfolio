#!/usr/bin/env node
// Builds public/trace/build-trace.json from trace/trace.jsonl, enriched with git metadata.
// Usage: node scripts/build-trace.mjs [--input <path>] [--output <path>]
// Privacy: the output is served publicly, so no author/committer names or emails are included.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_INPUT = "trace/trace.jsonl";
const DEFAULT_OUTPUT = "public/trace/build-trace.json";
const SEP = "\x1f";

/**
 * Display names for the roles in the raw log. Applied to the output only; each step keeps
 * the originally logged name as `loggedRole`. Unknown roles pass through unchanged.
 */
const ROLE_RENAMES = {
  builder: "implementation-worker",
  reviewer: "quality-reviewer",
  designer: "ui-design-director",
};

function displayRole(role) {
  if (typeof role !== "string") return "unknown";
  return Object.hasOwn(ROLE_RENAMES, role) ? ROLE_RENAMES[role] : role;
}

function parseArgs(argv) {
  const opts = { input: DEFAULT_INPUT, output: DEFAULT_OUTPUT };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === "--input" || arg === "--output") && argv[i + 1]) {
      opts[arg.slice(2)] = argv[++i];
    } else {
      console.warn(`Ignoring unknown or incomplete argument: ${arg}`);
    }
  }
  return { input: resolve(ROOT, opts.input), output: resolve(ROOT, opts.output) };
}

function git(args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function gitAvailable() {
  try {
    git(["rev-parse", "--is-inside-work-tree"]);
    return true;
  } catch {
    return false;
  }
}

function parseShortstat(text) {
  const num = (re) => Number(text.match(re)?.[1] ?? 0);
  return {
    filesChanged: num(/(\d+) files? changed/),
    insertions: num(/(\d+) insertions?\(\+\)/),
    deletions: num(/(\d+) deletions?\(-\)/),
  };
}

const commitCache = new Map();

function lookupCommit(ref) {
  if (commitCache.has(ref)) return commitCache.get(ref);
  let info = null;
  try {
    const [hash, shortHash, date, subject] = git([
      "show", "-s", `--format=%H${SEP}%h${SEP}%cI${SEP}%s`, ref, "--",
    ]).split(SEP);
    const stats = parseShortstat(git(["show", "--shortstat", "--format=", hash, "--"]));
    info = { hash, shortHash, date, subject, ...stats };
  } catch {
    info = null;
  }
  commitCache.set(ref, info);
  return info;
}

function readTrace(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    console.error(`Error: cannot read trace file ${path} (${err.code ?? err.message})`);
    process.exit(1);
  }
  const steps = [];
  const invalid = [];
  text.split(/\r?\n/).forEach((raw, idx) => {
    if (!raw.trim()) return;
    try {
      const entry = JSON.parse(raw);
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error("line is not a JSON object");
      }
      steps.push(entry);
    } catch (err) {
      invalid.push({ line: idx + 1, error: err.message });
    }
  });
  return { steps, invalid };
}

function durationSeconds(start, end) {
  const s = Date.parse(start);
  const e = Date.parse(end);
  return Number.isFinite(s) && Number.isFinite(e) ? (e - s) / 1000 : null;
}

const CORRECTABLE_FIELDS = ["start", "end"];

/**
 * Splits correction records (`"type":"correction"`) from real steps. The log is append-only, so
 * a correction overrides fields of earlier steps instead of editing their lines.
 */
function splitCorrections(entries) {
  const steps = [];
  const corrections = [];
  for (const entry of entries) {
    if (entry.type === "correction") corrections.push(entry);
    else steps.push(entry);
  }
  return { steps, corrections };
}

/**
 * Applies corrections in log order (later ones override earlier ones). Each corrected step gets
 * `corrected: { by, start?, end? }` holding the originally logged values. Returns the summary
 * list for the output.
 */
function applyCorrections(entries, corrections) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return corrections.map((c) => {
    const applies = [];
    const targets = c.corrections && typeof c.corrections === "object" ? c.corrections : {};
    for (const [stepId, fields] of Object.entries(targets)) {
      const step = byId.get(stepId);
      if (!step) {
        console.warn(`Warning: correction ${c.id} names unknown step ${stepId}; ignored`);
        continue;
      }
      const original = step.corrected ?? { by: null };
      for (const field of CORRECTABLE_FIELDS) {
        if (fields?.[field] === undefined) continue;
        if (!(field in original)) original[field] = step[field];
        step[field] = fields[field];
      }
      original.by = c.id;
      step.corrected = original;
      applies.push(stepId);
    }
    return { id: c.id ?? null, field: c.field ?? null, reason: c.reason ?? null, applies };
  });
}

function increment(obj, key) {
  obj[key] = (obj[key] ?? 0) + 1;
}

/**
 * Turns a git remote URL into a browsable https URL with no credentials.
 * Handles https://, ssh://, git:// and scp-style (git@host:owner/repo) forms.
 */
function normaliseRemoteUrl(raw) {
  if (!raw) return null;
  let url = raw.trim();
  const scp = url.match(/^(?:[^@/\s]+@)?([^:/\s]+):(?!\/\/)(.+)$/);
  if (scp) url = `https://${scp[1]}/${scp[2]}`;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!["https:", "http:", "ssh:", "git:"].includes(parsed.protocol)) return null;
  const path = parsed.pathname.replace(/\/+$/, "").replace(/\.git$/, "");
  if (!path || path === "/") return null;
  // Rebuild from host + path only, which drops user:password@, port, query and hash.
  return `https://${parsed.hostname}${path}`;
}

function remoteUrl() {
  try {
    return normaliseRemoteUrl(git(["remote", "get-url", "origin"]));
  } catch {
    return null;
  }
}

function buildRepo(steps) {
  try {
    const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
    const head = git(["rev-parse", "--short", "HEAD"]);
    const hashes = git(["log", "--reverse", "--format=%H", "HEAD"]).split("\n").filter(Boolean);
    const commits = hashes.map((hash) => {
      const info = lookupCommit(hash);
      return {
        ...info,
        steps: steps.filter((s) => s.git?.hash === hash).map((s) => s.id),
      };
    });
    return { branch, head, remoteUrl: remoteUrl(), commits };
  } catch {
    return null;
  }
}

/**
 * Links each logged error to the first later "fixed" step whose sections overlap it (or, for an
 * error with no sections, the first later "fixed" step). Statuses are left as logged; the error
 * gets `resolvedBy` and the fixing step gets `resolves`.
 */
function linkResolvedErrors(steps) {
  const sectionsOf = (step) => (Array.isArray(step.sections) ? step.sections : []);
  steps.forEach((step, i) => {
    if (step.status !== "error") return;
    const errorSections = new Set(sectionsOf(step));
    const fixer = steps.slice(i + 1).find(
      (later) =>
        later.status === "fixed" &&
        (errorSections.size === 0 || sectionsOf(later).some((s) => errorSections.has(s))),
    );
    if (!fixer) return;
    step.resolvedBy = fixer.id;
    (fixer.resolves ??= []).push(step.id);
  });
}

function main() {
  const { input, output } = parseArgs(process.argv.slice(2));
  const { steps: lines, invalid } = readTrace(input);
  const { steps: entries, corrections: correctionRecords } = splitCorrections(lines);
  const corrections = applyCorrections(entries, correctionRecords);

  for (const bad of invalid) {
    console.warn(`Warning: skipped malformed line ${bad.line}: ${bad.error}`);
  }

  const hasGit = gitAvailable();

  const totals = {
    steps: entries.length,
    commits: 0,
    stepsWithoutCommit: 0,
    errors: 0,
    openErrors: 0,
    resolvedErrors: 0,
    fixed: 0,
    byStatus: { ok: 0, error: 0, fixed: 0, other: 0 },
    byRole: {},
    bySection: {},
    durationSeconds: 0,
    firstStart: null,
    lastEnd: null,
    invalidLines: invalid.length,
  };

  const distinctCommits = new Set();
  let firstStartMs = Infinity;
  let lastEndMs = -Infinity;

  const steps = entries.map((entry) => {
    const role = displayRole(entry.role);
    let duration = durationSeconds(entry.start, entry.end);
    if (duration !== null && duration < 0) {
      console.warn(`Warning: step ${entry.id} ends before it starts; duration left empty`);
      duration = null;
    }
    const step = {
      ...entry,
      role,
      loggedRole: entry.role ?? null,
      durationSeconds: duration,
    };

    if (step.durationSeconds !== null) totals.durationSeconds += step.durationSeconds;
    const startMs = Date.parse(entry.start);
    const endMs = Date.parse(entry.end);
    if (Number.isFinite(startMs) && startMs < firstStartMs) {
      firstStartMs = startMs;
      totals.firstStart = entry.start;
    }
    if (Number.isFinite(endMs) && endMs > lastEndMs) {
      lastEndMs = endMs;
      totals.lastEnd = entry.end;
    }

    if (entry.status in totals.byStatus) totals.byStatus[entry.status]++;
    else totals.byStatus.other++;
    increment(totals.byRole, role);
    for (const section of Array.isArray(entry.sections) ? entry.sections : []) {
      increment(totals.bySection, section);
    }

    if (entry.commit) {
      distinctCommits.add(entry.commit);
      step.git = hasGit ? lookupCommit(String(entry.commit)) : null;
      if (!step.git) step.gitMissing = true;
    } else {
      totals.stepsWithoutCommit++;
      step.git = null;
    }
    return step;
  });

  linkResolvedErrors(steps);

  totals.commits = distinctCommits.size;
  totals.errors = totals.byStatus.error;
  totals.resolvedErrors = steps.filter((s) => s.status === "error" && s.resolvedBy).length;
  totals.openErrors = totals.errors - totals.resolvedErrors;
  totals.fixed = totals.byStatus.fixed;

  const result = {
    generatedAt: new Date().toISOString(),
    source: relative(ROOT, input).replace(/\\/g, "/"),
    totals,
    repo: hasGit ? buildRepo(steps) : null,
    corrections,
    steps,
    invalid,
  };

  try {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify(result, null, 2) + "\n", "utf8");
  } catch (err) {
    console.error(`Error: cannot write ${output} (${err.message})`);
    process.exit(1);
  }

  const roles = Object.entries(totals.byRole).map(([r, n]) => `${r} ${n}`).join(", ");
  console.log(
    `Trace: ${totals.steps} steps, ${totals.commits} commits, ${totals.errors} errors (${totals.openErrors} open), ` +
      `${totals.fixed} fixed, ${corrections.length} correction${corrections.length === 1 ? "" : "s"}, ${totals.invalidLines} invalid lines; roles: ${roles}. ` +
      `Wrote ${relative(ROOT, output).replace(/\\/g, "/")}.`,
  );
}

main();
