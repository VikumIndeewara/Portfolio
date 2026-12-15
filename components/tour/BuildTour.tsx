"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { roleColor, type TraceStep } from "@/lib/traceShared";
import {
  hopOffsets,
  nextSpeed,
  placeNear,
  roleOffset,
  slotMs,
  targetPoint,
  truncateLabel,
  typedChars,
  type Point,
  type TourSpeed,
} from "@/lib/tour";

const STORAGE_KEY = "buildTour:v1:seen";
const TRACE_URL = "/trace/build-trace.json";
const ACTIVE_CLASS = "tour-active";
const SHOWN_ATTR = "data-tour-shown";
const STATUS_RED = "#dc3c3d";
const COMPLETE_HOLD_MS = 1500;
const LABEL_BOX = { width: 320, height: 64 };
/** Default cursor/label glide (seconds at 1x). */
const MOVE_S = 0.7;
const MIN_MOVE_S = 0.15;
/** Real-time scroll settling: minimum wait, stable frames required, hard cap. */
const SETTLE_MIN_MS = 120;
const SETTLE_STABLE_FRAMES = 2;
const SETTLE_CAP_MS = 1000;

type TourStep = Pick<TraceStep, "id" | "role" | "action" | "status" | "sections">;
type Phase = "idle" | "running" | "complete" | "done";

/** Guards against replaying within one page load when storage is unavailable. */
let playedThisLoad = false;

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSeen(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    /* storage unavailable: the module flag still prevents a replay */
  }
}

function parseSteps(data: unknown): TourStep[] {
  if (!data || typeof data !== "object") return [];
  const raw = (data as { steps?: unknown }).steps;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((s): TourStep[] => {
    if (!s || typeof s !== "object") return [];
    const o = s as Record<string, unknown>;
    if (typeof o.role !== "string" || typeof o.action !== "string") return [];
    return [
      {
        id: typeof o.id === "string" ? o.id : "",
        role: o.role,
        action: o.action,
        status: typeof o.status === "string" ? o.status : "ok",
        sections: Array.isArray(o.sections)
          ? o.sections.filter((x): x is string => typeof x === "string")
          : [],
      },
    ];
  });
}

function findSection(name: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-section="${CSS.escape(name)}"]`);
}

function restorePage(): void {
  document.documentElement.classList.remove(ACTIVE_CLASS);
  document
    .querySelectorAll(`[${SHOWN_ATTR}]`)
    .forEach((el) => el.removeAttribute(SHOWN_ATTR));
}

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function offscreenStart(): Point {
  return { x: -48, y: window.innerHeight + 48 };
}

export default function BuildTour() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [typed, setTyped] = useState(0);
  const [speed, setSpeed] = useState<TourSpeed>(1);
  const [cursors, setCursors] = useState<Record<string, Point>>({});
  const [labelPos, setLabelPos] = useState<Point | null>(null);
  const [announce, setAnnounce] = useState("");
  const [moveS, setMoveS] = useState(MOVE_S);

  const speedRef = useRef<TourSpeed>(1);
  const barRef = useRef<HTMLDivElement>(null);

  // Gate + fetch. Nothing is rendered until the tour actually starts.
  useEffect(() => {
    if (playedThisLoad) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (readSeen()) return;

    const controller = new AbortController();
    fetch(TRACE_URL, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (controller.signal.aborted || playedThisLoad) return;
        const parsed = parseSteps(data);
        if (parsed.length === 0) return;
        playedThisLoad = true;
        writeSeen();
        const start = offscreenStart();
        const initial: Record<string, Point> = {};
        for (const s of parsed) initial[s.role] = start;
        setCursors(initial);
        setSteps(parsed);
        setPhase("running");
      })
      .catch(() => {
        /* silent: no tour */
      });
    return () => controller.abort();
  }, []);

  const roles = useMemo(() => {
    const seen: string[] = [];
    for (const s of steps) if (!seen.includes(s.role)) seen.push(s.role);
    return seen;
  }, [steps]);

  const active = phase === "running" || phase === "complete";

  /** Mirrors `active` for the hide cleanup below, which must not depend on it. */
  const activeRef = useRef(false);
  /** Set once the tour has ended; the scheduler never restarts after this. */
  const endedRef = useRef(false);

  // The dim class always matches state: added while the tour shows, removed
  // (with every shown mark) when it ends, unmounts or its route is hidden.
  useLayoutEffect(() => {
    activeRef.current = active && !endedRef.current;
    if (!activeRef.current) return;
    document.documentElement.classList.add(ACTIVE_CLASS);
    return restorePage;
  }, [active]);

  // Next.js hides this route with <Activity> on navigation instead of
  // unmounting it. Leaving mid-tour ends the tour for good (it is already
  // marked seen), so returning shows the normal page with no replay. On the
  // Strict Mode dev re-mount the tour has not started (phase is idle while
  // the fetch is pending), so activeRef is false and nothing is ended.
  useLayoutEffect(
    () => () => {
      if (!activeRef.current) return;
      activeRef.current = false;
      endedRef.current = true;
      restorePage();
      setPhase("done");
    },
    [],
  );

  const end = useCallback(() => {
    endedRef.current = true;
    setPhase("done");
  }, []);

  const skip = useCallback(() => {
    setAnnounce("Build tour skipped");
    end();
  }, [end]);

  // Single RAF-driven scheduler; virtual time advances at the current speed.
  useEffect(() => {
    if (!active || endedRef.current || steps.length === 0) return;

    const slot = slotMs(steps.length);
    let raf = 0;
    let last = performance.now();
    let idx = -1;
    let t = 0;
    let completeFor = -1;
    let typedNow = -1;
    let hops: HTMLElement[] = [];
    let pinned: boolean[] = [];
    const positions: Record<string, Point> = {};
    const start = offscreenStart();
    for (const r of roles) positions[r] = start;
    let offsets: number[] = [];
    let scrolled: boolean[] = [];
    let moved: boolean[] = [];
    /** Per hop: real time the scroll began, last measured top, stable frame count. */
    let scrollAt: number[] = [];
    let lastTop: number[] = [];
    let stable: number[] = [];
    let labelLength = 0;

    const bottomInset = () => (barRef.current?.offsetHeight ?? 120) + 24;

    /** Glide duration that still lands before the slot ends (faster if settling ate it). */
    const glideFor = () => {
      const remainingS = (slot - t) / speedRef.current / 1000;
      return Math.max(MIN_MOVE_S, Math.min(MOVE_S / speedRef.current, remainingS * 0.9));
    };

    const moveCursor = (role: string, to: Point, duration = MOVE_S / speedRef.current) => {
      positions[role] = to;
      setMoveS(duration);
      setCursors((prev) => ({ ...prev, [role]: to }));
      setLabelPos(placeNear(to, LABEL_BOX, viewport(), { bottomInset: bottomInset() }));
    };

    const pointFor = (el: HTMLElement, role: string): Point =>
      targetPoint(el.getBoundingClientRect(), viewport(), {
        offset: roleOffset(Math.max(0, roles.indexOf(role))),
        bottomInset: bottomInset(),
      });

    const beginStep = (i: number) => {
      idx = i;
      t = 0;
      typedNow = -1;
      const step = steps[i];
      hops = step.sections
        .map(findSection)
        .filter((el): el is HTMLElement => el !== null);
      pinned = hops.map((el) => ["sticky", "fixed"].includes(getComputedStyle(el).position));
      offsets = hopOffsets(slot, hops.length);
      scrolled = hops.map(() => false);
      moved = hops.map(() => false);
      scrollAt = hops.map(() => 0);
      lastTop = hops.map(() => Number.NaN);
      stable = hops.map(() => 0);
      labelLength = `${step.role} · ${truncateLabel(step.action)}`.length;
      setStepIndex(i);
      setTyped(0);
      if (i === 0) setAnnounce("Build tour started");

      // Bring a role's cursor on screen on its first step even with no target.
      if (hops.length === 0) {
        const cur = positions[step.role] ?? start;
        const off = roleOffset(Math.max(0, roles.indexOf(step.role)));
        const offscreen = cur.x < 0 || cur.y > window.innerHeight;
        if (offscreen) {
          moveCursor(step.role, {
            x: window.innerWidth * 0.45 + off.x,
            y: window.innerHeight * 0.35 + off.y,
          });
        } else {
          setLabelPos(placeNear(cur, LABEL_BOX, viewport(), { bottomInset: bottomInset() }));
        }
      }
    };

    /** Before leaving a step, reveal hops whose scroll never settled in time. */
    const flushStep = () => {
      let lastPending = -1;
      for (let h = 0; h < hops.length; h++) {
        if (moved[h]) continue;
        moved[h] = true;
        hops[h].setAttribute(SHOWN_ATTR, "");
        lastPending = h;
      }
      if (lastPending >= 0) {
        const role = steps[idx].role;
        moveCursor(role, pointFor(hops[lastPending], role), MIN_MOVE_S);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;

      if (completeFor >= 0) {
        completeFor += dt;
        if (completeFor >= COMPLETE_HOLD_MS) {
          end();
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        raf = requestAnimationFrame(tick);
        return;
      }

      if (idx < 0) beginStep(0);
      t += dt * speedRef.current;

      const step = steps[idx];
      const nextTyped = typedChars(labelLength, t, slot);
      if (nextTyped !== typedNow) {
        typedNow = nextTyped;
        setTyped(nextTyped);
      }

      for (let h = 0; h < hops.length; h++) {
        const el = hops[h];
        if (!scrolled[h] && t >= offsets[h]) {
          scrolled[h] = true;
          scrollAt[h] = now;
          if (!pinned[h]) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (!scrolled[h] || moved[h]) continue;
        // Measure only once the smooth scroll has settled: the rect must be
        // unchanged for a few frames (after a short grace for the scroll to
        // begin), capped in real time. Polled here, so nothing can leak.
        let settled = pinned[h];
        if (!settled) {
          const top = el.getBoundingClientRect().top;
          stable[h] = Math.abs(top - lastTop[h]) < 0.5 ? stable[h] + 1 : 0;
          lastTop[h] = top;
          const waited = now - scrollAt[h];
          settled =
            (waited >= SETTLE_MIN_MS && stable[h] >= SETTLE_STABLE_FRAMES) ||
            waited >= SETTLE_CAP_MS;
        }
        if (settled) {
          moved[h] = true;
          moveCursor(step.role, pointFor(el, step.role), glideFor());
          el.setAttribute(SHOWN_ATTR, "");
        }
      }

      if (t >= slot) {
        flushStep();
        if (idx + 1 < steps.length) {
          beginStep(idx + 1);
        } else {
          completeFor = 0;
          setPhase("complete");
          setAnnounce("Build tour finished");
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, steps, roles, end]);

  // Escape skips.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, skip]);

  const toggleSpeed = () => {
    const next = nextSpeed(speed);
    speedRef.current = next;
    setSpeed(next);
  };

  if (phase === "idle") return null;

  const total = steps.length;
  const current = phase === "complete" ? total : Math.min(stepIndex + 1, total);
  const step = steps[stepIndex];
  const labelText = step ? `${step.role} · ${truncateLabel(step.action)}` : "";
  const typingDone = typed >= labelText.length;
  const moveDuration = moveS;

  return createPortal(
    <>
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>

      <AnimatePresence>
        {active &&
          roles.map((role) => {
            const pos = cursors[role];
            if (!pos) return null;
            const isActive = phase === "running" && step?.role === role;
            const color = roleColor(role);
            return (
              <motion.div
                key={`cursor-${role}`}
                aria-hidden="true"
                className="pointer-events-none fixed left-0 top-0 z-[60]"
                initial={{ opacity: 0 }}
                animate={{ x: pos.x, y: pos.y, opacity: isActive ? 1 : 0.4 }}
                exit={{ opacity: 0, transition: { duration: 0.4 } }}
                transition={{
                  x: { duration: moveDuration, ease: [0.22, 1, 0.36, 1] },
                  y: { duration: moveDuration, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: 0.3 },
                }}
              >
                <svg width="22" height="22" viewBox="0 0 22 22" className="block">
                  <path
                    d="M3 2 L3 18.5 L7.4 14.4 L10.3 20.6 L13.2 19.3 L10.4 13.2 L16.4 13.2 Z"
                    fill={color}
                    stroke="#0b0f14"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="absolute left-5 top-5 flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-surface px-1.5 py-0.5 text-[10px] leading-none text-text shadow">
                  <span
                    className="inline-block size-1.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  {role}
                </span>
              </motion.div>
            );
          })}

        {phase === "running" && step && labelPos && (
          <motion.div
            key="tour-label"
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[61] max-w-[min(20rem,calc(100vw-1rem))] rounded-lg border border-border bg-surface/95 px-3 py-2 font-mono text-xs leading-snug text-text shadow-lg backdrop-blur"
            initial={{ opacity: 0 }}
            animate={{ x: labelPos.x, y: labelPos.y, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              x: { duration: moveDuration, ease: [0.22, 1, 0.36, 1] },
              y: { duration: moveDuration, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.2 },
            }}
          >
            <span>{labelText.slice(0, typed)}</span>
            {typingDone && (
              <span className="whitespace-nowrap">
                {" · "}
                <StatusMark status={step.status} />
                {step.status}
              </span>
            )}
          </motion.div>
        )}

        {active && (
          <div
            key="tour-bar"
            className="pointer-events-none fixed inset-x-0 bottom-3 z-[59] flex justify-center px-4"
          >
            <motion.div
              ref={barRef}
              role="region"
              aria-label="Build tour"
              className="pointer-events-auto w-full max-w-[640px] rounded-xl border border-border bg-surface/90 px-3 py-2 text-sm text-text shadow-xl backdrop-blur-md"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <div className="flex min-w-0 basis-full items-center gap-2 sm:basis-auto sm:flex-1">
                  <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
                    {phase === "complete" ? "Tour complete" : `${current}/${total}`}
                  </span>
                  <div
                    role="progressbar"
                    aria-label="Build tour progress"
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={current}
                    className="h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-border"
                  >
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-500"
                      style={{ width: `${total ? (current / total) * 100 : 0}%` }}
                    />
                  </div>
                </div>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleSpeed}
                    aria-label={`Playback speed ${speed}×, change to ${nextSpeed(speed)}×`}
                    className="min-h-11 min-w-11 rounded-md px-2 font-mono text-xs text-text hover:bg-bg"
                  >
                    {speed}×
                  </button>
                  <Link
                    href="/build-trace"
                    onClick={end}
                    className="flex min-h-11 items-center rounded-md px-2 text-xs text-accent hover:bg-bg"
                  >
                    View build trace
                  </Link>
                  <span className="hidden whitespace-nowrap px-1 text-xs text-muted sm:inline">
                    <kbd className="rounded border border-border px-1 font-mono text-[10px]">Esc</kbd>{" "}
                    to skip
                  </span>
                  <button
                    type="button"
                    onClick={skip}
                    aria-label="Skip build tour"
                    className="min-h-11 min-w-11 rounded-md px-2 text-xs text-text hover:bg-bg"
                  >
                    Skip
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs leading-snug text-muted">
                Cursor movement is a visualization of the logged build steps — the real work
                was done in code, not by moving a mouse.
              </p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}

function StatusMark({ status }: { status: string }) {
  if (status !== "error" && status !== "fixed") return null;
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
      className="mr-1 inline-block align-[-1px]"
    >
      <circle
        cx="5"
        cy="5"
        r={status === "error" ? 5 : 3.75}
        fill={status === "error" ? STATUS_RED : "none"}
        stroke={status === "error" ? "none" : STATUS_RED}
        strokeWidth="1.5"
      />
    </svg>
  );
}
