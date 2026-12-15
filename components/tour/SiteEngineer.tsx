"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { TourFinishReason } from "@/lib/build-tour";

/** How a chapter row got its tick: by finishing during the run, or by Skip. */
export type ChapterMark = "run" | "skip" | null;

export interface SiteEngineerProps {
  /** Chapter names from the engine's onStart, in order. */
  chapters: string[];
  /** Index of the chapter being built (-1: none). */
  current: number;
  /** One entry per chapter: set once that chapter's 'done' event fired. */
  done: ChapterMark[];
  finish: TourFinishReason | null;
  /** Called once the exit slide has finished; the parent then unmounts us. */
  onExited: () => void;
}

/* ---------- palette ---------- */

const OUTLINE = "#0b0f14";
const FUR = "#a16207";
const FUR_DARK = "#92400e";
const TAIL = "#78350f";
const TAN = "#deb071";
const HAT = "#facc15";
const HAT_DARK = "#eab308";
const BLUEPRINT = "#22d3ee";
const PAPER = "#f4f1e8";
const INK = "#1f2937";
const MONO = "var(--font-geist-mono), ui-monospace, Menlo, monospace";
const CONFETTI_COLORS = ["#f4f4f5", "#fb923c", "#34d399", "#a78bfa", "#22d3ee"];

/* ---------- timings (ms) ---------- */

const WAVE_AT = 2000; // complete: speech bubble ends, wave starts
const EXIT_AFTER_COMPLETE = 3100;
const EXIT_AFTER_SKIP = 1200;
const SKIP_TICK_STAGGER = 0.06; // s
const THOUGHT_EVERY = 1200;

/* ---------- layout ---------- */

const EDGE = 16; // px from the viewport's right/bottom edge
const GAP = 10; // clearance above the tour bar / replay button
const SVG_W = 120;
const SVG_H = 140;
const DESKTOP_H = 148; // rendered character height (px), desktop
const COMPACT_H = 80; // rendered character height (px), phones
const COMPACT_QUERY = "(max-width: 479px)";

type Stage = "watch" | "celebrate" | "wave" | "nod" | "exit";
type Late = "wave" | "exit" | null;

function subscribeCompact(onChange: () => void): () => void {
  const mql = window.matchMedia(COMPACT_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function useCompact(): boolean {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  );
}

/** Deterministic 0..1 noise, so confetti needs no randomness during render. */
const noise = (i: number, n: number): number => {
  const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const CONFETTI = Array.from({ length: 20 }, (_, i) => ({
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  // fan out sideways (biased left: the character sits against the right edge);
  // the speech bubble is layered above, so pieces pass behind it
  dx: (i % 2 ? -1 : 0.45) * (40 + noise(i, 1) * 110),
  up: 30 + noise(i, 2) * 60,
  fall: 80 + noise(i, 3) * 60,
  rot: (noise(i, 4) - 0.5) * 720,
  w: 5 + noise(i, 5) * 4,
  h: 3 + noise(i, 6) * 5,
  delay: noise(i, 7) * 0.12,
  round: i % 4 === 0,
}));

const THOUGHTS = ["dots", "gear", "ruler", "question"] as const;
type Thought = (typeof THOUGHTS)[number];

/* ---------- small pieces ---------- */

function ThoughtIcon({ kind }: { kind: Thought }) {
  const common = { stroke: INK, strokeWidth: 1.6, fill: "none", strokeLinecap: "round" as const };
  switch (kind) {
    case "dots":
      return (
        <g fill={INK}>
          <circle cx="6" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="18" cy="12" r="1.8" />
        </g>
      );
    case "gear":
      return (
        <g>
          {Array.from({ length: 8 }, (_, k) => (
            <rect key={k} x="10.6" y="3.5" width="2.8" height="4" rx="0.6" fill={INK} transform={`rotate(${k * 45} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="5.6" fill={INK} />
          <circle cx="12" cy="12" r="2.1" fill="#fff" />
        </g>
      );
    case "ruler":
      return (
        <g transform="rotate(-30 12 12)">
          <rect x="2.5" y="9" width="19" height="6" rx="1" fill="#fde68a" stroke={INK} strokeWidth="1.3" />
          {[5.5, 8.5, 11.5, 14.5, 17.5].map((x, k) => (
            <line key={x} x1={x} y1="9" x2={x} y2={k % 2 ? 11 : 12.3} {...common} strokeWidth="1" />
          ))}
        </g>
      );
    default:
      return (
        <text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="700" fill={INK} fontFamily={MONO}>
          ?
        </text>
      );
  }
}

function Tick({ delay }: { delay: number }) {
  return (
    <motion.path
      d="M2.2 6.4 L4.9 9.2 L10 2.6"
      fill="none"
      stroke={INK}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.3, ease: "easeOut", delay }}
    />
  );
}

/* ---------- the character ---------- */

interface Look {
  ex: number;
  ey: number;
  tilt: number;
}

interface BeaverProps {
  blink: boolean;
  look: Look;
  stage: Stage;
  armRef: RefObject<SVGGElement | null>;
  headRef: RefObject<SVGGElement | null>;
  size: { w: number; h: number };
}

const viewBoxOrigin = (x: number, y: number): CSSProperties => ({
  transformBox: "view-box",
  transformOrigin: `${x}px ${y}px`,
});

/** Original cartoon beaver site engineer: hard hat, glasses, tool belt, blueprint tail. */
function Beaver({ blink, look, stage, armRef, headRef, size }: BeaverProps) {
  const celebrating = stage === "celebrate";
  const sw = 1.8;
  return (
    <svg
      width={size.w}
      height={size.h}
      viewBox={`0 0 ${SVG_W} ${SVG_H}`}
      style={{ display: "block", overflow: "visible" }}
      focusable="false"
    >
      <defs>
        <clipPath id="se-tail-clip">
          <ellipse cx="97" cy="116" rx="21" ry="11.5" transform="rotate(-28 97 116)" />
        </clipPath>
      </defs>

      {/* tail with glowing blueprint lines (the fantasy touch) */}
      <ellipse cx="97" cy="116" rx="21" ry="11.5" transform="rotate(-28 97 116)" fill={TAIL} stroke={OUTLINE} strokeWidth={sw} />
      <motion.g
        clipPath="url(#se-tail-clip)"
        stroke={BLUEPRINT}
        strokeWidth="0.9"
        fill="none"
        style={{ filter: `drop-shadow(0 0 1.6px ${BLUEPRINT})` }}
        animate={{ opacity: [0.35, 0.75, 0.35] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
      >
        <g transform="rotate(-28 97 116)">
          <line x1="74" y1="111" x2="120" y2="111" />
          <line x1="74" y1="116" x2="120" y2="116" />
          <line x1="74" y1="121" x2="120" y2="121" />
          <line x1="86" y1="100" x2="86" y2="132" />
          <line x1="97" y1="100" x2="97" y2="132" />
          <line x1="108" y1="100" x2="108" y2="132" />
          <circle cx="97" cy="116" r="3.2" strokeDasharray="2 1.5" />
        </g>
      </motion.g>

      {/* feet */}
      <ellipse cx="46" cy="133" rx="11" ry="5" fill={FUR_DARK} stroke={OUTLINE} strokeWidth={sw} />
      <ellipse cx="74" cy="133" rx="11" ry="5" fill={FUR_DARK} stroke={OUTLINE} strokeWidth={sw} />

      {/* body + belly */}
      <path d="M30 128 C24 100 34 78 60 76 C86 78 96 100 90 128 Q60 137 30 128 Z" fill={FUR} stroke={OUTLINE} strokeWidth={sw} />
      <ellipse cx="60" cy="104" rx="19" ry="18" fill={TAN} />

      {/* tool belt: strap, buckle, pouch, wrench */}
      <path d="M29.5 114 Q60 122.5 90.5 114 L91 120.5 Q60 129 29 120.5 Z" fill="#3f3f46" stroke={OUTLINE} strokeWidth={1.5} />
      <rect x="55" y="116.5" width="10" height="7" rx="1.2" fill={HAT} stroke={OUTLINE} strokeWidth={1.3} />
      <path d="M36 112 L37.5 103 M34.6 104 Q37.5 99 40.4 104" stroke="#a1a1aa" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <rect x="74" y="117" width="10" height="10" rx="1.5" fill="#57534e" stroke={OUTLINE} strokeWidth={1.3} />
      <line x1="74.5" y1="120" x2="83.5" y2="120" stroke={OUTLINE} strokeWidth="1" />

      {/* left arm: holds the paper (the HTML card tucks under this paw) */}
      <path d="M38 85 Q22 90 11 98" stroke={OUTLINE} strokeWidth="11.5" strokeLinecap="round" fill="none" />
      <path d="M38 85 Q22 90 11 98" stroke={FUR} strokeWidth="8" strokeLinecap="round" fill="none" />
      <circle cx="10" cy="98" r="6.2" fill={FUR} stroke={OUTLINE} strokeWidth={sw} />
      <path d="M6.5 96 Q8.5 94.5 10.5 96" stroke={OUTLINE} strokeWidth="1" fill="none" />

      {/* head (nods via WAAPI on headRef; glances via the inner tilt) */}
      <g ref={headRef} style={viewBoxOrigin(60, 80)}>
        <g style={{ ...viewBoxOrigin(60, 80), transform: `rotate(${look.tilt}deg)`, transition: "transform .45s ease-out" }}>
          <circle cx="32" cy="41" r="6" fill={FUR_DARK} stroke={OUTLINE} strokeWidth={sw} />
          <circle cx="88" cy="41" r="6" fill={FUR_DARK} stroke={OUTLINE} strokeWidth={sw} />
          <circle cx="60" cy="52" r="29" fill={FUR} stroke={OUTLINE} strokeWidth={sw} />
          <ellipse cx="60" cy="67" rx="15.5" ry="11" fill={TAN} />
          <ellipse cx="40" cy="63" rx="4.2" ry="2.6" fill="#fb7185" opacity="0.35" />
          <ellipse cx="80" cy="63" rx="4.2" ry="2.6" fill="#fb7185" opacity="0.35" />

          {/* eyes: whites + pupils (blink squashes them) */}
          <g style={{ ...viewBoxOrigin(60, 49), transform: blink ? "scaleY(0.12)" : "none", transition: "transform 70ms linear" }}>
            <circle cx="48" cy="49" r="7.4" fill="#fff" stroke={OUTLINE} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            <circle cx="72" cy="49" r="7.4" fill="#fff" stroke={OUTLINE} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            <g style={{ transform: `translate(${look.ex}px, ${look.ey}px)`, transition: "transform .35s ease-out" }}>
              <circle cx="48" cy="50" r="4.3" fill={OUTLINE} />
              <circle cx="72" cy="50" r="4.3" fill={OUTLINE} />
              <circle cx="46.4" cy="48.3" r="1.6" fill="#fff" />
              <circle cx="70.4" cy="48.3" r="1.6" fill="#fff" />
              <circle cx="49.6" cy="51.7" r="0.7" fill="#fff" />
              <circle cx="73.6" cy="51.7" r="0.7" fill="#fff" />
            </g>
          </g>

          {/* round glasses */}
          <g stroke={OUTLINE} strokeWidth={sw} fill="none" strokeLinecap="round">
            <circle cx="48" cy="49" r="10" fill="rgba(186,230,253,0.14)" />
            <circle cx="72" cy="49" r="10" fill="rgba(186,230,253,0.14)" />
            <path d="M58 48 Q60 45.8 62 48" />
            <path d="M38 47 L32.5 44.5 M82 47 L87.5 44.5" />
          </g>
          <path d="M40.6 45.2 Q41.4 41.6 44.6 40.2" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.75" />

          {/* nose, mouth, buck teeth */}
          <ellipse cx="60" cy="60" rx="5.6" ry="3.8" fill="#3b1d0a" stroke={OUTLINE} strokeWidth="1" />
          <ellipse cx="58.3" cy="58.9" rx="1.6" ry="0.9" fill="#fff" opacity="0.6" />
          <path d="M60 63.8 L60 66.5 M52.5 66 Q60 71 67.5 66" stroke={OUTLINE} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <rect x="55.6" y="67.6" width="4.4" height="6.6" rx="1" fill="#fff" stroke={OUTLINE} strokeWidth="1.2" />
          <rect x="60" y="67.6" width="4.4" height="6.6" rx="1" fill="#fff" stroke={OUTLINE} strokeWidth="1.2" />

          {/* hard hat: pops up and lands during the celebration */}
          <motion.g
            animate={celebrating ? { y: [0, -22, -22, 0], rotate: [0, -16, 10, 0] } : { y: 0, rotate: 0 }}
            transition={celebrating ? { duration: 1.0, delay: 0.12, times: [0, 0.35, 0.6, 1], ease: "easeInOut" } : { duration: 0.2 }}
          >
            <path d="M30.5 32 C30.5 9 89.5 9 89.5 32 Z" fill={HAT} stroke={OUTLINE} strokeWidth={sw} strokeLinejoin="round" />
            <path d="M56 12.6 Q60 11.4 64 12.6 L64 31.5 L56 31.5 Z" fill="#fde047" stroke={OUTLINE} strokeWidth="1.2" />
            <path d="M38.5 26 Q40.5 19.5 46.5 16.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />
            <rect x="22" y="30" width="76" height="6.4" rx="3.2" fill={HAT_DARK} stroke={OUTLINE} strokeWidth={sw} />
          </motion.g>
        </g>
      </g>

      {/* right arm + pencil: scribbles / waves via WAAPI on armRef (pivot = shoulder) */}
      <g ref={armRef} style={viewBoxOrigin(84, 86)}>
        <path d="M84 86 Q93 96 82 101" stroke={OUTLINE} strokeWidth="11.5" strokeLinecap="round" fill="none" />
        <path d="M84 86 Q93 96 82 101" stroke={FUR} strokeWidth="8" strokeLinecap="round" fill="none" />
        <g transform="translate(80 100) rotate(32)">
          <path d="M-6 0 L0 -2.4 L0 2.4 Z" fill="#fde68a" stroke={OUTLINE} strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M-6 0 L-3.9 -0.85 L-3.9 0.85 Z" fill={INK} />
          <rect x="0" y="-2.4" width="17" height="4.8" fill="#f59e0b" stroke={OUTLINE} strokeWidth="1.1" />
          <rect x="17" y="-2.4" width="2.6" height="4.8" fill="#a1a1aa" stroke={OUTLINE} strokeWidth="1.1" />
          <rect x="19.6" y="-2.4" width="3.4" height="4.8" rx="1.2" fill="#f472b6" stroke={OUTLINE} strokeWidth="1.1" />
        </g>
        <circle cx="81" cy="100.5" r="6" fill={FUR} stroke={OUTLINE} strokeWidth={sw} />
      </g>
    </svg>
  );
}

/* ---------- main component ---------- */

/**
 * Decorative "site engineer" that watches the build tour, ticks off each
 * chapter on its paper as the engine reports it done, and celebrates at the end.
 * Rendered in a portal, fixed bottom-right, always above the tour bar / replay button.
 */
export default function SiteEngineer({ chapters, current, done, finish, onExited }: SiteEngineerProps) {
  const compact = useCompact();
  const s = (compact ? COMPACT_H : DESKTOP_H) / SVG_H;
  const size = { w: Math.round(SVG_W * s), h: Math.round(SVG_H * s) };

  const rootRef = useRef<HTMLDivElement>(null);
  const charRef = useRef<HTMLDivElement>(null);
  const armRef = useRef<SVGGElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const lookPaperUntil = useRef(0);

  const [bottom, setBottom] = useState(EDGE);
  const [blink, setBlink] = useState(false);
  const [thought, setThought] = useState(0);
  const [look, setLook] = useState<Look>({ ex: -1.5, ey: -1, tilt: -3 });
  const [late, setLate] = useState<Late>(null);

  const stage: Stage = finish === null ? "watch" : (late ?? (finish === "complete" ? "celebrate" : "nod"));
  const watching = stage === "watch";

  // Stay above the tour bar and the replay button wherever they would overlap.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let raf = 0;
    const observed = new Set<Element>();
    const measure = () => {
      raf = 0;
      const me = root.getBoundingClientRect();
      let b = EDGE;
      for (const el of document.querySelectorAll(".bt-bar, .bt-replay")) {
        if (!observed.has(el)) {
          observed.add(el);
          ro.observe(el);
        }
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.right > me.left - GAP && r.left < me.right + GAP) b = Math.max(b, window.innerHeight - r.top + GAP);
      }
      setBottom(Math.round(b));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // Blink every 2–4 s.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        t = setTimeout(() => {
          setBlink(false);
          loop();
        }, 140);
      }, 2000 + Math.random() * 2000);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  // Thought bubble cycles while watching.
  useEffect(() => {
    if (!watching) return;
    const id = setInterval(() => setThought((i) => (i + 1) % THOUGHTS.length), THOUGHT_EVERY);
    return () => clearInterval(id);
  }, [watching]);

  // Glance toward the section being built (or at the paper right after a tick).
  const currentName = current >= 0 ? chapters[current] : undefined;
  useEffect(() => {
    const update = () => {
      const svg = charRef.current;
      if (!svg) return;
      let dx = -1;
      let dy = 0.55; // default: the paper, down-left
      if (!watching) {
        dx = 0;
        dy = 0;
      } else if (performance.now() >= lookPaperUntil.current && currentName) {
        const sec = document.querySelector(`[data-section="${CSS.escape(currentName)}"]`);
        const r = sec?.getBoundingClientRect();
        if (r && r.width) {
          const me = svg.getBoundingClientRect();
          const visTop = Math.max(0, r.top);
          const visBottom = Math.min(window.innerHeight, r.bottom);
          const cy = visBottom > visTop ? (visTop + visBottom) / 2 : r.top + r.height / 2;
          dx = r.left + r.width / 2 - (me.left + me.width / 2);
          dy = cy - (me.top + me.height * 0.35);
        }
      }
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      setLook((prev) => {
        const q = (v: number, step: number) => Math.round(v / step) * step;
        const next = { ex: q(ux * 2.4, 0.4), ey: q(uy * 2.1, 0.35), tilt: q(ux * 6 + uy * 2, 1) };
        return prev.ex === next.ex && prev.ey === next.ey && prev.tilt === next.tilt ? prev : next;
      });
    };
    const id = setInterval(update, 250);
    const first = requestAnimationFrame(update);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(first);
    };
  }, [currentName, watching]);

  // Each chapter finished during the run: quick pencil scribble, glance at the paper.
  const runTicks = done.filter((d) => d === "run").length;
  useEffect(() => {
    if (!runTicks) return;
    lookPaperUntil.current = performance.now() + 600;
    armRef.current?.animate(
      [
        { transform: "rotate(0deg)" },
        { transform: "rotate(20deg) translate(-1px, 1px)" },
        { transform: "rotate(13deg) translate(1px, -1px)" },
        { transform: "rotate(21deg) translate(-1px, 1px)" },
        { transform: "rotate(13deg)" },
        { transform: "rotate(0deg)" },
      ],
      { duration: 450, easing: "ease-in-out" },
    );
  }, [runTicks]);

  // Finish sequences.
  useEffect(() => {
    if (!finish) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (finish === "complete") {
      timers.push(setTimeout(() => setLate("wave"), WAVE_AT));
      timers.push(setTimeout(() => setLate("exit"), EXIT_AFTER_COMPLETE));
    } else {
      headRef.current?.animate(
        [
          { transform: "translateY(0) rotate(0deg)" },
          { transform: "translateY(3px) rotate(4deg)" },
          { transform: "translateY(0) rotate(0deg)" },
          { transform: "translateY(3px) rotate(4deg)" },
          { transform: "translateY(0) rotate(0deg)" },
        ],
        { duration: 700, delay: 150, easing: "ease-in-out" },
      );
      timers.push(setTimeout(() => setLate("exit"), EXIT_AFTER_SKIP));
    }
    return () => timers.forEach(clearTimeout);
  }, [finish]);

  // Wave goodbye with the pencil arm (raised outward, away from the body).
  useEffect(() => {
    if (stage !== "wave") return;
    const a = armRef.current?.animate(
      [
        { transform: "rotate(0deg)" },
        { transform: "rotate(-150deg)", offset: 0.22 },
        { transform: "rotate(-128deg)", offset: 0.4 },
        { transform: "rotate(-155deg)", offset: 0.58 },
        { transform: "rotate(-128deg)", offset: 0.76 },
        { transform: "rotate(-150deg)", offset: 0.9 },
        { transform: "rotate(-150deg)" },
      ],
      { duration: 1100, easing: "ease-in-out", fill: "forwards" },
    );
    return () => a?.cancel();
  }, [stage]);

  const doneCount = done.filter(Boolean).length;
  // stagger the ticks Skip added, in row order
  const skipOrder = new Map<number, number>();
  done.forEach((d, i) => {
    if (d === "skip") skipOrder.set(i, skipOrder.size);
  });

  const fontSize = compact ? 10 : 12;
  const paperW = compact ? 98 : 158;

  const paper = (
    <div
      style={{
        position: "relative",
        width: paperW,
        marginRight: compact ? -9 : -18,
        marginBottom: compact ? 14 : 26,
        padding: compact ? "9px 6px 5px" : "13px 9px 8px",
        background: PAPER,
        color: INK,
        borderRadius: 4,
        border: `1.5px solid ${OUTLINE}`,
        boxShadow: "0 6px 18px rgba(0,0,0,.45)",
        transform: "rotate(-2.5deg)",
        fontFamily: MONO,
        fontSize,
        lineHeight: 1.25,
        boxSizing: "border-box",
      }}
    >
      {/* clipboard clip */}
      <div
        style={{
          position: "absolute",
          top: -6,
          left: "50%",
          width: compact ? 26 : 34,
          height: 9,
          transform: "translateX(-50%)",
          background: "#a1a1aa",
          border: `1.5px solid ${OUTLINE}`,
          borderRadius: 3,
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontWeight: 700,
          letterSpacing: 0.5,
          borderBottom: `1px solid ${INK}`,
          paddingBottom: 2,
          marginBottom: 3,
          fontSize: fontSize - 1,
        }}
      >
        <span>SITE LOG</span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {doneCount}/{chapters.length}
        </span>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {chapters.slice(0, 8).map((name, i) => {
          const mark = done[i];
          const active = i === current && !mark && finish === null;
          return (
            <li
              key={name + i}
              data-se-row=""
              data-done={mark ? "" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                gap: compact ? 3 : 5,
                padding: compact ? "1px 2px" : "1.5px 3px",
                borderRadius: 2,
                background: active ? "linear-gradient(90deg, rgba(250,204,21,.55), rgba(250,204,21,.2))" : "transparent",
                transition: "background .3s",
              }}
            >
              <svg width={compact ? 10 : 12} height={compact ? 10 : 12} viewBox="0 0 12 12" style={{ flex: "none", overflow: "visible" }}>
                <rect
                  x="0.75"
                  y="0.75"
                  width="10.5"
                  height="10.5"
                  rx="1.5"
                  fill="none"
                  stroke={mark ? "#0e7490" : "#9ca3af"}
                  strokeWidth="1.3"
                />
                {mark ? <Tick delay={mark === "skip" ? (skipOrder.get(i) ?? 0) * SKIP_TICK_STAGGER : 0} /> : null}
              </svg>
              <span
                style={{
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  opacity: mark ? 0.7 : 1,
                  fontWeight: active ? 700 : 500,
                }}
              >
                {name}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const bubbleScale = compact ? 0.8 : 1;
  const cs = compact ? 0.8 : 1.1; // confetti spread/size

  return createPortal(
    <div
      ref={rootRef}
      aria-hidden="true"
      data-site-engineer=""
      style={{
        position: "fixed",
        right: EDGE,
        bottom,
        // above the tour's cursor layer (.bt-layer, 9999), below the bar / replay button (10001)
        zIndex: 10000,
        pointerEvents: "none",
        transition: "bottom .35s ease",
      }}
    >
      <motion.div
        style={{ display: "flex", alignItems: "flex-end" }}
        initial={{ x: 180, opacity: 0, scale: 0.85 }}
        animate={stage === "exit" ? { x: 220, opacity: 0, scale: 0.9 } : { x: 0, opacity: 1, scale: 1 }}
        transition={stage === "exit" ? { duration: 0.45, ease: "easeIn" } : { type: "spring", stiffness: 260, damping: 20 }}
        onAnimationComplete={() => {
          if (stage === "exit") onExited();
        }}
      >
        {paper}
        <div ref={charRef} style={{ position: "relative", zIndex: 1, width: size.w, height: size.h }}>
          {/* thought bubble, above-left of the head; trailing dots point at the hat */}
          <div
            style={{
              position: "absolute",
              left: 12 * s,
              bottom: size.h - 8 * s,
              transform: `scale(${bubbleScale})`,
              transformOrigin: "bottom left",
            }}
          >
            <AnimatePresence>
              {watching ? (
                <motion.div
                  key="thought"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.2 }}
                  style={{ position: "relative", width: 44, height: 40 }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      width: 38,
                      height: 30,
                      borderRadius: 15,
                      background: "#fff",
                      border: `1.5px solid ${OUTLINE}`,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <AnimatePresence mode="wait">
                      <motion.svg
                        key={THOUGHTS[thought]}
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        initial={{ opacity: 0, y: 4, rotate: -20 }}
                        animate={{ opacity: 1, y: 0, rotate: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                      >
                        <ThoughtIcon kind={THOUGHTS[thought]} />
                      </motion.svg>
                    </AnimatePresence>
                  </div>
                  <span style={{ position: "absolute", left: 32, top: 30, width: 7, height: 7, borderRadius: 9, background: "#fff", border: `1.5px solid ${OUTLINE}` }} />
                  <span style={{ position: "absolute", left: 40, top: 36, width: 4, height: 4, borderRadius: 9, background: "#fff", border: `1.5px solid ${OUTLINE}` }} />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* confetti burst from the hard hat */}
          {stage === "celebrate" ? (
            <div style={{ position: "absolute", left: 60 * s, top: 24 * s, width: 0, height: 0, zIndex: 0 }}>
              {CONFETTI.map((c, i) => (
                <motion.span
                  key={i}
                  data-se-confetti=""
                  initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                  animate={{ x: c.dx * cs, y: [0, -c.up * cs, (-c.up + c.fall) * cs], rotate: c.rot, opacity: [1, 1, 0] }}
                  transition={{ duration: 1.5, delay: 0.15 + c.delay, ease: "easeOut", times: [0, 0.35, 1] }}
                  style={{
                    position: "absolute",
                    left: (-c.w * cs) / 2,
                    top: (-c.h * cs) / 2,
                    width: c.w * cs,
                    height: (c.round ? c.w : c.h) * cs,
                    borderRadius: c.round ? "50%" : 1,
                    background: c.color,
                  }}
                />
              ))}
            </div>
          ) : null}

          <motion.div
            style={{ position: "relative", zIndex: 1, filter: "drop-shadow(0 6px 10px rgba(0,0,0,.45))" }}
            animate={
              stage === "celebrate"
                ? { y: [0, -16, 0, -16, 0] }
                : watching
                  ? { y: [0, -2.5, 0] }
                  : { y: 0 }
            }
            transition={
              stage === "celebrate"
                ? { duration: 1.0, times: [0, 0.25, 0.5, 0.75, 1], ease: "easeInOut" }
                : watching
                  ? { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.2 }
            }
          >
            <Beaver blink={blink} look={look} stage={stage} armRef={armRef} headRef={headRef} size={size} />
          </motion.div>
          {/* speech bubble: above the confetti and the popping hard hat, kept on-screen */}
          <div
            style={{
              position: "absolute",
              right: compact ? 4 : 18 * s,
              bottom: size.h + (compact ? 18 : 24) * s,
              zIndex: 2,
            }}
          >
            <AnimatePresence>
              {stage === "celebrate" ? (
                <motion.div
                  key="speech"
                  initial={{ opacity: 0, scale: 0.4, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.2 } }}
                  transition={{ type: "spring", stiffness: 420, damping: 18 }}
                  style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    gap: compact ? 5 : 7,
                    whiteSpace: "nowrap",
                    padding: compact ? "6px 11px" : "8px 15px",
                    borderRadius: 12,
                    background: "#fff",
                    color: INK,
                    border: `2px solid ${OUTLINE}`,
                    font: `700 ${compact ? 13 : 16}px/1.15 ${MONO}`,
                    letterSpacing: 0.2,
                    boxShadow: "0 6px 18px rgba(0,0,0,.45)",
                    transformOrigin: "bottom right",
                  }}
                >
                  Built!
                  <svg width={compact ? 13 : 16} height={compact ? 13 : 16} viewBox="0 0 16 16" style={{ display: "block" }}>
                    <path d="M2.5 8.6 L6.3 12.2 L13.5 3.8" fill="none" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span
                    style={{
                      position: "absolute",
                      right: compact ? 14 : 20,
                      bottom: -7,
                      width: 11,
                      height: 11,
                      background: "#fff",
                      borderRight: `2px solid ${OUTLINE}`,
                      borderBottom: `2px solid ${OUTLINE}`,
                      transform: "rotate(45deg)",
                    }}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
