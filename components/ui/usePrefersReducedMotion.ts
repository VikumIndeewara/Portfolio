"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

const getSnapshot = (): boolean => window.matchMedia(QUERY).matches;
const getServerSnapshot = (): boolean => false;

/**
 * Hydration-safe reduced-motion flag.
 *
 * framer-motion's `useReducedMotion` reads matchMedia on the first client
 * render, so it can disagree with the server (which cannot know). This hook
 * returns `false` for the server render and during hydration, then switches
 * to the real preference right after, and live-updates when it changes.
 * Components should key their animated subtree on the result so it remounts
 * in its final state when reduced motion is on.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
