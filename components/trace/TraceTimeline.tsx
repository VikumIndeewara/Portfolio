"use client";

import { useState, type KeyboardEvent } from "react";
import {
  ROLE_FILL_TEXT_COLOR,
  STATUS_COLORS,
  formatDuration,
  formatTimeUtc,
  orderedRoles,
  roleColor,
} from "@/lib/traceShared";

export interface TimelineStep {
  id: string;
  role: string;
  action: string;
  status: string;
  start: string;
  end: string;
  durationSeconds: number | null;
}

interface TraceTimelineProps {
  steps: TimelineStep[];
  firstStart: string;
  lastEnd: string;
  byRole: Record<string, number>;
}

/** The strip never renders narrower than this; it scrolls inside its wrapper. */
const MIN_STRIP_PX = 720;
const MIN_BAR_PX = 6;
const BAR_GAP_PX = 2;
/** A direct id label is drawn only when the bar is at least this wide at minimum size. */
const LABEL_MIN_PX = 30;
const LANE_HEIGHT_PX = 40;
const TICK_MINUTES = 5;
const ACTION_MAX = 70;

interface Bar extends TimelineStep {
  leftPct: number;
  widthPct: number;
  lane: number;
  showLabel: boolean;
}

function layoutBars(steps: TimelineStep[], t0: number, t1: number): { bars: Bar[]; lanes: number } {
  const span = Math.max(t1 - t0, 1);
  const laneEnds: number[] = [];
  const sorted = [...steps].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  const bars = sorted.map((step): Bar => {
    const s = Date.parse(step.start);
    const e = Math.max(Date.parse(step.end), s);
    const leftPct = ((s - t0) / span) * 100;
    const widthPct = ((e - s) / span) * 100;
    // Lane packing in pixels at the minimum strip width, so min-width bars never collide.
    const startPx = (leftPct / 100) * MIN_STRIP_PX;
    const endPx = startPx + Math.max(MIN_BAR_PX, (widthPct / 100) * MIN_STRIP_PX);
    let lane = laneEnds.findIndex((laneEnd) => laneEnd + BAR_GAP_PX <= startPx + 0.01);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(endPx);
    } else {
      laneEnds[lane] = endPx;
    }
    return {
      ...step,
      leftPct,
      widthPct,
      lane,
      showLabel: (widthPct / 100) * MIN_STRIP_PX >= LABEL_MIN_PX,
    };
  });

  return { bars, lanes: Math.max(laneEnds.length, 1) };
}

function ticks(t0: number, t1: number): { pct: number; label: string }[] {
  const step = TICK_MINUTES * 60_000;
  const span = Math.max(t1 - t0, 1);
  const out: { pct: number; label: string }[] = [];
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) {
    out.push({ pct: ((t - t0) / span) * 100, label: formatTimeUtc(new Date(t).toISOString()) });
  }
  return out;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function StatusMarker({ status, className = "" }: { status: string; className?: string }) {
  if (status === "error") {
    return (
      <svg viewBox="0 0 10 10" width={10} height={10} aria-hidden="true" className={className}>
        <path d="M0 1h10L5 9.5z" fill={STATUS_COLORS.error} />
      </svg>
    );
  }
  if (status === "fixed") {
    return (
      <svg viewBox="0 0 10 10" width={10} height={10} aria-hidden="true" className={className}>
        <circle cx="5" cy="5" r="4" fill="none" stroke={STATUS_COLORS.fixed} strokeWidth="2" />
      </svg>
    );
  }
  return null;
}

export default function TraceTimeline({ steps, firstStart, lastEnd, byRole }: TraceTimelineProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const t0 = Date.parse(firstStart);
  const t1 = Date.parse(lastEnd);
  const { bars, lanes } = layoutBars(steps, t0, t1);
  const tickMarks = ticks(t0, t1);
  const active = bars.find((b) => b.id === activeId) ?? null;
  const roles = orderedRoles(byRole);
  const lanesHeight = lanes * LANE_HEIGHT_PX;

  const clearOn = (id: string) => setActiveId((cur) => (cur === id ? null : cur));
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape") setActiveId(null);
  };

  return (
    <div>
      {/* Legend: always visible, labels in text ink. */}
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs text-text">
        {roles.map(([role]) => (
          <li key={role} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-sm"
              style={{ backgroundColor: roleColor(role) }}
            />
            {role}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <StatusMarker status="error" />
          error
        </li>
        <li className="flex items-center gap-2">
          <StatusMarker status="fixed" />
          fixed
        </li>
      </ul>

      <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-surface">
        <div className="px-5 pb-24 pt-4" style={{ minWidth: MIN_STRIP_PX + 40 }}>
          <div className="relative">
            <div className="relative" style={{ height: lanesHeight }}>
              {/* Faint vertical grid at each tick. */}
              {tickMarks.map((t) => (
                <span
                  key={t.pct}
                  aria-hidden="true"
                  className="absolute inset-y-0 w-px bg-grid"
                  style={{ left: `${t.pct}%` }}
                />
              ))}

              {bars.map((bar) => {
                const label = `${bar.id}, ${bar.role}, ${formatDuration(bar.durationSeconds)}, status ${bar.status}: ${bar.action}`;
                return (
                  <button
                    key={bar.id}
                    type="button"
                    aria-label={label}
                    onMouseEnter={() => setActiveId(bar.id)}
                    onMouseLeave={() => clearOn(bar.id)}
                    onFocus={() => setActiveId(bar.id)}
                    onBlur={() => clearOn(bar.id)}
                    onKeyDown={onKeyDown}
                    className="group absolute flex cursor-default flex-col items-stretch rounded p-0 outline-offset-2"
                    style={{
                      left: `${bar.leftPct}%`,
                      top: bar.lane * LANE_HEIGHT_PX,
                      height: LANE_HEIGHT_PX - 4,
                      width: `max(${MIN_BAR_PX}px, calc(${bar.widthPct}% - ${BAR_GAP_PX}px))`,
                    }}
                  >
                    <span className="flex h-3 justify-center">
                      <StatusMarker status={bar.status} />
                    </span>
                    <span
                      className="mt-1 flex h-6 items-center justify-center overflow-hidden rounded transition-[filter] group-hover:brightness-110 group-focus-visible:brightness-110"
                      style={{ backgroundColor: roleColor(bar.role) }}
                    >
                      {bar.showLabel && (
                        <span
                          aria-hidden="true"
                          className="font-mono text-[11px] font-semibold"
                          style={{ color: ROLE_FILL_TEXT_COLOR }}
                        >
                          {bar.id}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Time axis (UTC). */}
            <div aria-hidden="true" className="relative mt-2 h-5 font-mono text-[11px] text-muted">
              {tickMarks.map((t) => (
                <span key={t.pct} className="absolute -translate-x-1/2" style={{ left: `${t.pct}%` }}>
                  {t.label}
                </span>
              ))}
            </div>

            {active && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-10 w-64 rounded-lg border border-border bg-bg px-3 py-2 text-xs text-text shadow-lg"
                style={{
                  top: (active.lane + 1) * LANE_HEIGHT_PX + 4,
                  ...(active.leftPct < 50
                    ? { left: `${active.leftPct}%` }
                    : { right: `${Math.max(0, 100 - active.leftPct - active.widthPct)}%` }),
                }}
              >
                <p className="flex items-center gap-2 font-mono">
                  <span className="font-semibold">{active.id}</span>
                  <span className="flex items-center gap-1.5 text-muted">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: roleColor(active.role) }}
                    />
                    {active.role}
                  </span>
                  <span className="ml-auto text-muted">{formatDuration(active.durationSeconds)}</span>
                </p>
                <p className="mt-1 leading-snug">{truncate(active.action, ACTION_MAX)}</p>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-muted">
                  <StatusMarker status={active.status} />
                  {active.status} · {formatTimeUtc(active.start)}–{formatTimeUtc(active.end)} UTC
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="mt-2 font-mono text-[11px] text-muted sm:hidden">Scroll the strip sideways to see every step.</p>
    </div>
  );
}
