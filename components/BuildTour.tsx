"use client";

import { useEffect } from "react";
import { BuildTour as BuildTourEngine, type TourStep } from "@/lib/build-tour";
import { ROLE_COLORS, UNKNOWN_ROLE_COLOR, type TraceStep } from "@/lib/traceShared";

const TRACE_URL = "/trace/build-trace.json";
const START_DELAY_MS = 500;

declare global {
  interface Window {
    /** Set by the anti-flash script in app/layout.tsx when it adds `bt-pending` on a hard load. */
    __btArmed?: boolean;
  }
}

function clearPending(): void {
  document.documentElement.classList.remove("bt-pending");
}

/** Mounted instances; lets cleanup tell a real unmount from a StrictMode re-run. */
let liveInstances = 0;

function toTourSteps(raw: unknown): TourStep[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Partial<TraceStep>[])
    .filter((s) => typeof s?.id === "string" && typeof s.role === "string")
    .map((s) => ({
      id: String(s.id),
      role: String(s.role),
      action: String(s.action ?? ""),
      status: String(s.status ?? ""),
      sections: Array.isArray(s.sections) ? s.sections.map(String) : [],
    }));
}

/**
 * Homepage build-tour replay (engine: lib/build-tour.js). Fetches the build trace
 * at runtime and plays the tour once per browser; afterwards the engine shows a
 * floating "Replay animation" button (removed on unmount). Renders nothing.
 */
export default function BuildTour() {
  useEffect(() => {
    // Only play after a hard load of "/" that the anti-flash script armed, never
    // after a client-side navigation.
    if (!window.__btArmed) return;
    liveInstances++;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tour: BuildTourEngine | undefined;

    fetch(TRACE_URL, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ steps?: unknown }>;
      })
      .then((json) => {
        if (controller.signal.aborted) return;
        const steps = toTourSteps(json.steps);
        if (!steps.length) {
          clearPending();
          return;
        }
        const roles: Record<string, string> = { ...ROLE_COLORS };
        for (const s of steps) roles[s.role] ??= UNKNOWN_ROLE_COLOR;

        tour = new BuildTourEngine({
          steps,
          roles,
          onlyFirstVisit: true,
          traceHref: "/build-trace",
          note: "Cursor movement is a visualization",
        });
        timer = setTimeout(() => {
          if (!window.__btArmed) return;
          window.__btArmed = false;
          // The safety timeout already revealed the content: don't play (or mark seen).
          if (!document.documentElement.classList.contains("bt-pending")) return;
          tour?.start();
        }, START_DELAY_MS);
      })
      .catch(() => {
        // An abort comes from cleanup, which handles bt-pending itself.
        if (!controller.signal.aborted) clearPending();
      });

    return () => {
      controller.abort();
      clearTimeout(timer);
      tour?.destroy();
      liveInstances--;
      // A StrictMode re-run mounts again synchronously; keep content hidden for it.
      queueMicrotask(() => {
        if (!liveInstances) clearPending();
      });
    };
  }, []);

  return null;
}
