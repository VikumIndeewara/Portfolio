import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { site } from "@/content/site";
import TraceTimeline, { type TimelineStep } from "@/components/trace/TraceTimeline";
import {
  STATUS_COLORS,
  formatDateUtc,
  formatDuration,
  formatTimeUtc,
  orderedRoles,
  roleColor,
  trace,
  type TraceRepo,
  type TraceStep,
} from "@/lib/buildTrace";

/** "time corrected (c01)" for a step whose logged times were changed by a correction record. */
function correctionNote(step: TraceStep): string | undefined {
  return step.corrected ? `time corrected (${step.corrected.by})` : undefined;
}

function correctionReason(step: TraceStep): string | undefined {
  return trace.corrections.find((c) => c.id === step.corrected?.by)?.reason;
}

export const metadata: Metadata = {
  title: `Build trace — ${site.name}`,
  description:
    "How this portfolio was built: every agent step, its status, timing and the commit it produced.",
};

const CONTAINER = "mx-auto w-full max-w-6xl px-6";
const CARD = "rounded-xl border border-border bg-surface";

/** Mono index label in the same style as the homepage SectionHeading. */
function Eyebrow({ index, label }: { index: number; label: string }) {
  return (
    <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.2em] text-accent">
      <span>
        {String(index).padStart(2, "0")} / {label}
      </span>
      <span aria-hidden="true" className="h-px w-12 bg-accent/40" />
    </p>
  );
}

function StatTile({
  value,
  label,
  className = "",
  children,
}: {
  value: number | string;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`${CARD} p-5 ${className}`}>
      <dt className="font-mono text-xs uppercase tracking-[0.18em] text-muted">{label}</dt>
      <dd className="mt-2 text-4xl font-bold tabular-nums tracking-tight text-text">{value}</dd>
      {children}
    </div>
  );
}

function RoleDot({ role }: { role: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ backgroundColor: roleColor(role) }}
    />
  );
}

/* ---------- 1. Summary ---------- */

/** "1 logged error, resolved by a later fix." / "2 logged errors, 1 resolved by a later fix." */
function errorsCaption(errors: number, resolved: number): string {
  if (errors === 0) return "No errors were logged.";
  const logged = `${errors} logged ${errors === 1 ? "error" : "errors"}`;
  if (resolved === errors) return `${logged}, ${errors === 1 ? "resolved" : "all resolved"} by a later fix.`;
  if (resolved === 0) return `${logged}, none fixed yet.`;
  return `${logged}, ${resolved} resolved by a later fix.`;
}

function TraceSummary() {
  const { totals } = trace;
  const roles = orderedRoles(totals.byRole);
  const range =
    totals.firstStart && totals.lastEnd
      ? `${formatDateUtc(totals.firstStart)}, ${formatTimeUtc(totals.firstStart)}–${formatTimeUtc(totals.lastEnd)} UTC`
      : null;

  return (
    <section data-section="TraceSummary" aria-labelledby="trace-summary-heading" className="pt-16 sm:pt-24">
      <div className={CONTAINER}>
        <Link
          href="/"
          className="mb-8 flex w-fit items-center font-mono text-sm text-accent underline-offset-4 hover:underline"
        >
          ← Back to home
        </Link>
        <Eyebrow index={1} label="Build trace" />
        <h1 id="trace-summary-heading" className="mt-3 text-4xl font-bold tracking-tight text-text sm:text-5xl md:text-6xl">
          How this site was built
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          This portfolio was planned, built, polished and reviewed by a small team of AI agents. Below is the log of
          every step they took, with the commit each one produced.
        </p>

        <aside className={`${CARD} mt-8 border-l-2 border-l-accent p-5 leading-relaxed text-text`}>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">Note</p>
          <p className="mt-2 text-base font-medium">
            Steps, results and commits are real. Cursor movement in the homepage tour is a visualization.
          </p>
          <p className="mt-2 text-xs text-muted">
            Timestamps are recorded at step boundaries and approximate to within about a minute. Commit links work
            once the branch is pushed to GitHub.
          </p>
        </aside>
        <dl className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-6">
          <StatTile value={totals.steps} label="Steps" />
          <StatTile value={totals.commits} label="Commits" />
          <StatTile value={roles.length} label="Roles" className="col-span-2">
            <ul className="mt-3 space-y-1 font-mono text-xs text-text">
              {roles.map(([role, count]) => (
                <li key={role} className="flex items-center gap-2">
                  <RoleDot role={role} />
                  <span>{role}</span>
                  <span className="ml-auto tabular-nums text-muted">{count}</span>
                </li>
              ))}
            </ul>
          </StatTile>
          <StatTile value={totals.openErrors} label="Errors open">
            <p className="mt-3 text-xs text-muted">{errorsCaption(totals.errors, totals.resolvedErrors)}</p>
          </StatTile>
          <StatTile value={totals.fixed} label="Errors fixed">
            <p className="mt-3 text-xs text-muted">Errors that occurred during a step and were fixed.</p>
          </StatTile>
        </dl>

        <p className="mt-4 font-mono text-xs text-muted">
          {formatDuration(totals.durationSeconds)} of recorded step time
          {range && <> · {range}</>}
        </p>
        {trace.corrections.length > 0 && (
          <p className="mt-1 text-xs text-muted">
            {trace.corrections.length} {trace.corrections.length === 1 ? "correction" : "corrections"} applied to
            logged times; originals are kept in the data.
          </p>
        )}

      </div>
    </section>
  );
}

/* ---------- 2. Timeline ---------- */

function TraceTimelineSection() {
  const { totals, steps } = trace;
  if (!totals.firstStart || !totals.lastEnd) return null;
  const timelineSteps: TimelineStep[] = steps.map((s) => ({
    id: s.id,
    role: s.role,
    action: s.action,
    status: s.status,
    start: s.start,
    end: s.end,
    durationSeconds: s.durationSeconds,
    hasCommit: s.git != null || s.commit != null,
    resolvedBy: s.resolvedBy,
    correctionNote: correctionNote(s),
  }));

  return (
    <section data-section="TraceTimeline" aria-labelledby="trace-timeline-heading" className="pt-20">
      <div className={CONTAINER}>
        <Eyebrow index={2} label="Timeline" />
        <h2 id="trace-timeline-heading" className="mt-3 text-3xl font-bold tracking-tight text-text sm:text-4xl">
          Steps over time
        </h2>
        <p className="mt-3 max-w-2xl text-muted">
          One thin bar per step in time order, placed at its start time and sized by duration, coloured by role. A tick
          above a bar marks a commit; a mark below it flags an error or a fixed error. Steps that ran in parallel sit
          on separate rows. Hover or focus a bar for details.
        </p>
        <div className="mt-8">
          <TraceTimeline
            steps={timelineSteps}
            firstStart={totals.firstStart}
            lastEnd={totals.lastEnd}
            byRole={totals.byRole}
          />
        </div>
      </div>
    </section>
  );
}

/* ---------- 3. Step list ---------- */

const STATUS_LABEL: Record<string, string> = { ok: "ok", fixed: "fixed", error: "error" };

function StatusBadge({ status }: { status: string }) {
  if (status === "error") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold text-bg"
        style={{ backgroundColor: STATUS_COLORS.error }}
      >
        <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
          <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        {STATUS_LABEL.error}
      </span>
    );
  }
  if (status === "fixed") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs text-text"
        style={{ borderColor: STATUS_COLORS.fixed }}
      >
        <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
          <circle cx="6" cy="6" r="4" fill="none" stroke={STATUS_COLORS.fixed} strokeWidth="2" />
        </svg>
        {STATUS_LABEL.fixed}
      </span>
    );
  }
  if (status === "ok") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 font-mono text-xs text-text">
        <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
          <path
            d="M2.5 6.5l2.5 2.5 4.5-5.5"
            fill="none"
            stroke={STATUS_COLORS.ok}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {STATUS_LABEL.ok}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-border px-2.5 py-0.5 font-mono text-xs text-muted">
      {status}
    </span>
  );
}

function CommitInfo({ step, repo }: { step: TraceStep; repo: TraceRepo | null }) {
  if (step.gitMissing) return <p className="font-mono text-xs text-muted">Commit not found</p>;
  if (!step.git) return <p className="font-mono text-xs text-muted">No commit</p>;

  const { git } = step;
  const stats = `+${git.insertions} −${git.deletions}, ${git.filesChanged} ${git.filesChanged === 1 ? "file" : "files"}`;
  const body = (
    <>
      <span className="font-mono text-accent">{git.shortHash}</span>{" "}
      <span className="text-text">{git.subject}</span>{" "}
      <span className="whitespace-nowrap font-mono text-muted">{stats}</span>
    </>
  );

  if (!repo?.remoteUrl) return <p className="text-xs leading-relaxed">{body}</p>;

  return (
    <a
      href={`${repo.remoteUrl}/commit/${git.hash}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Commit ${git.shortHash}: ${git.subject}, ${stats} ${site.a11y.newTabSuffix}`}
      className="inline-block text-xs leading-relaxed underline-offset-4 hover:underline"
    >
      {body}
    </a>
  );
}

const STEP_LINK = "font-mono text-xs text-accent underline-offset-4 hover:underline";

/** Cross-links between an error and the later step that fixed it. */
function ResolutionLinks({ step }: { step: TraceStep }) {
  if (step.resolvedBy) {
    return (
      <a href={`#step-${step.resolvedBy}`} className={STEP_LINK}>
        {`resolved by ${step.resolvedBy}`}
      </a>
    );
  }
  if (!step.resolves?.length) return null;
  return (
    <span className="font-mono text-xs text-muted">
      {step.resolves.map((id, i) => (
        <span key={id}>
          {i > 0 && ", "}
          <a href={`#step-${id}`} className={STEP_LINK}>
            {i === 0 ? `fixes ${id}` : id}
          </a>
        </span>
      ))}
    </span>
  );
}

function StepCard({ step, repo }: { step: TraceStep; repo: TraceRepo | null }) {
  return (
    <li id={`step-${step.id}`} className={`${CARD} scroll-mt-24 p-5`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-mono text-sm font-semibold text-text">{step.id}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 font-mono text-xs text-text">
          <RoleDot role={step.role} />
          {step.role}
          {step.loggedRole && step.loggedRole !== step.role && (
            <span className="text-muted">(logged as {step.loggedRole})</span>
          )}
        </span>
        <StatusBadge status={step.status} />
        <ResolutionLinks step={step} />
        <span className="font-mono text-xs text-muted sm:ml-auto">
          <time dateTime={step.start}>{formatTimeUtc(step.start)}</time>→
          <time dateTime={step.end}>{formatTimeUtc(step.end)}</time> UTC · {formatDuration(step.durationSeconds)}
          {step.corrected && (
            <span title={correctionReason(step)} className="ml-2 cursor-help">
              · {correctionNote(step)}
            </span>
          )}
        </span>
      </div>

      <p className="mt-3 break-words font-medium text-text">{step.action}</p>
      <p className="mt-1 break-words text-sm text-muted">{step.result}</p>

      {step.sections.length > 0 && (
        <ul aria-label="Sections touched" className="mt-3 flex flex-wrap gap-1.5">
          {step.sections.map((section) => (
            <li
              key={section}
              className="rounded-md border border-border bg-bg/70 px-2 py-0.5 font-mono text-[11px] text-text"
            >
              {section}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 border-t border-border pt-3">
        <CommitInfo step={step} repo={repo} />
      </div>
    </li>
  );
}

function TraceSteps() {
  return (
    <section data-section="TraceSteps" aria-labelledby="trace-steps-heading" className="py-20 sm:pb-28">
      <div className={CONTAINER}>
        <Eyebrow index={3} label="Steps" />
        <h2 id="trace-steps-heading" className="mt-3 text-3xl font-bold tracking-tight text-text sm:text-4xl">
          Every step, in order
        </h2>
        <ol className="mt-8 space-y-4">
          {trace.steps.map((step) => (
            <StepCard key={step.id} step={step} repo={trace.repo} />
          ))}
        </ol>
      </div>
    </section>
  );
}

export default function BuildTracePage() {
  return (
    <main id="top" className="flex-1">
      <TraceSummary />
      <TraceTimelineSection />
      <TraceSteps />
    </main>
  );
}
