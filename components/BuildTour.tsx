"use client";

import { useEffect } from "react";
import { BuildTour as BuildTourEngine, type TourStep } from "@/lib/build-tour";
import { ROLE_COLORS, UNKNOWN_ROLE_COLOR, type TraceStep } from "@/lib/traceShared";

const TRACE_URL = "/trace/build-trace.json";
const START_DELAY_MS = 500;

function clearPending(): void {
  document.documentElement.classList.remove("bt-pending");
}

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
 * at runtime and plays the tour once per browser. Renders nothing.
 */
export default function BuildTour() {
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tour: BuildTourEngine | undefined;

    fetch(TRACE_URL, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ steps?: unknown }>;
      })
      .then((json) => {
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
        timer = setTimeout(() => tour?.start(), START_DELAY_MS);
      })
      .catch(() => {
        clearPending();
      });

    return () => {
      controller.abort();
      clearTimeout(timer);
      tour?.skip();
      clearPending();
    };
  }, []);

  return null;
}
