/**
 * Build-trace types and role/status colours, free of the JSON import so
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
  role: string;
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
}

export interface TraceTotals {
  steps: number;
  commits: number;
  stepsWithoutCommit: number;
  errors: number;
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
  steps: TraceStep[];
  invalid: { line: number; error: string }[];
}

/** Validated categorical palette for the dark surface, in fixed order. */
export const ROLE_ORDER = ["orchestrator", "builder", "designer", "reviewer"] as const;

const ROLE_COLORS: Record<string, string> = {
  orchestrator: "#338ced",
  builder: "#e76624",
  designer: "#00a888",
  reviewer: "#d28e05",
};

export const UNKNOWN_ROLE_COLOR = "#8b98a5";

export const STATUS_COLORS = {
  ok: "#0aac23",
  error: "#dc3c3d",
  fixed: "#dc3c3d",
} as const;

export function roleColor(role: string): string {
  return ROLE_COLORS[role] ?? UNKNOWN_ROLE_COLOR;
}
