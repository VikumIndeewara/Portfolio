/**
 * Build-trace types, role/status colours and formatting helpers, free of the JSON import so
 * client code (e.g. the homepage build tour, which fetches the trace at
 * runtime) can use them without bundling the trace data.
 */
export type TraceStatus = "ok" | "error" | "fixed";

export interface TraceGitInfo {
  hash: string;
  shortHash: string;
  date: string;
  subject: string;
  filesChanged: number;
  insertions: number;
  deletions: number;
}

export interface TraceStep {
  id: string;
  /** Display role name (see ROLE_ORDER). */
  role: string;
  /** The role name as originally written in the raw log. */
  loggedRole?: string | null;
  action: string;
  result: string;
  /** Usually a TraceStatus; anything else is shown as-is. */
  status: string;
  start: string;
  end: string;
  commit: string | null;
  sections: string[];
  durationSeconds: number | null;
  git: TraceGitInfo | null;
  gitMissing?: boolean;
  /** On an error step: id of the later "fixed" step that resolved it. */
  resolvedBy?: string;
  /** On a "fixed" step: ids of the earlier error steps it resolved. */
  resolves?: string[];
  /** Set when a correction record changed start/end; holds the originally logged values. */
  corrected?: TraceStepCorrected;
}

export interface TraceStepCorrected {
  /** Id of the (last) correction record applied. */
  by: string;
  start?: string;
  end?: string;
}

/** A correction record from the append-only log, applied to earlier steps. */
export interface TraceCorrection {
  id: string;
  field: string;
  reason: string;
  /** Ids of the steps it changed. */
  applies: string[];
}

export interface TraceTotals {
  steps: number;
  commits: number;
  stepsWithoutCommit: number;
  /** Steps logged with status "error". */
  errors: number;
  /** Logged errors with no later fixing step. */
  openErrors: number;
  /** Logged errors resolved by a later "fixed" step. */
  resolvedErrors: number;
  fixed: number;
  byStatus: Record<string, number>;
  byRole: Record<string, number>;
  bySection: Record<string, number>;
  durationSeconds: number;
  firstStart: string | null;
  lastEnd: string | null;
  invalidLines: number;
}

export interface TraceRepoCommit extends TraceGitInfo {
  steps: string[];
}

export interface TraceRepo {
  branch: string;
  head: string;
  remoteUrl: string | null;
  commits: TraceRepoCommit[];
}

export interface BuildTrace {
  generatedAt: string;
  source: string;
  totals: TraceTotals;
  repo: TraceRepo | null;
  corrections: TraceCorrection[];
  steps: TraceStep[];
  invalid: { line: number; error: string }[];
}

/**
 * Role display names, in fixed palette order. scripts/build-trace.mjs maps the raw log names
 * (builder, reviewer, designer) to these; the originals are kept on each step as `loggedRole`.
 */
export const ROLE_ORDER = [
  "orchestrator",
  "implementation-worker",
  "quality-reviewer",
  "ui-design-director",
] as const;

/** Role colours for the dark surface. orchestrator is near-white: put dark text (#111) on it. */
export const ROLE_COLORS: Record<string, string> = {
  orchestrator: "#f4f4f5",
  "implementation-worker": "#fb923c",
  "quality-reviewer": "#34d399",
  "ui-design-director": "#a78bfa",
};

export const UNKNOWN_ROLE_COLOR = "#9ca3af";

/** Text colour for labels drawn on a role-colour fill (all fills are light). */
export const ROLE_FILL_TEXT_COLOR = "#111";

export const STATUS_COLORS = {
  ok: "#0aac23",
  error: "#dc3c3d",
  fixed: "#dc3c3d",
} as const;

export function roleColor(role: string): string {
  return ROLE_COLORS[role] ?? UNKNOWN_ROLE_COLOR;
}

/** Roles in palette order, followed by any unknown roles alphabetically. */
export function orderedRoles(byRole: Record<string, number>): [string, number][] {
  const known = ROLE_ORDER.filter((r) => r in byRole).map(
    (r): [string, number] => [r, byRole[r]],
  );
  const rest = Object.entries(byRole)
    .filter(([r]) => !(ROLE_ORDER as readonly string[]).includes(r))
    .sort(([a], [b]) => a.localeCompare(b));
  return [...known, ...rest];
}

/** "2m 16s", "45s", "1h 3m". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  return rem ? `${m}m ${rem}s` : `${m}m`;
}

/** "17:07" in UTC, deterministic regardless of server timezone. */
export function formatTimeUtc(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toISOString().slice(11, 16);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "15 Dec 2026" in UTC. */
export function formatDateUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
