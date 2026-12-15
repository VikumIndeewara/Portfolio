"use client";

import {
  motion,
  useScroll,
  useTransform,
  type Variants,
} from "framer-motion";
import { Fragment, useRef } from "react";
import { site } from "@/content/site";
import GridBackdrop from "@/components/ui/GridBackdrop";
import { usePrefersReducedMotion } from "@/components/ui/usePrefersReducedMotion";

const EASE = [0.22, 1, 0.36, 1] as const;

/** The scroll cue jumps to the About section (falls back to the first nav link). */
const SCROLL_TARGET = site.nav.find((l) => l.id === "about") ?? site.nav[0];

/* ------------------------------------------------------------------ */
/* Decorative chart geometry (deterministic so SSR and client match)   */
/* ------------------------------------------------------------------ */

const VB_W = 480;
const VB_H = 360;
const PLOT = { left: 44, right: 456, top: 24, bottom: 316 } as const;
const N_POINTS = 22;

/** Logistic "fit" in unit space: x, y both in [0, 1]. */
const fit = (x: number): number => 0.12 + 0.72 / (1 + Math.exp(-9 * (x - 0.52)));

/** Deterministic pseudo-noise in [-1, 1]. */
const noise = (i: number): number => {
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

const px = (x: number): number => PLOT.left + x * (PLOT.right - PLOT.left);
const py = (y: number): number => PLOT.bottom - y * (PLOT.bottom - PLOT.top);
const r2 = (n: number): string => n.toFixed(2);

const CURVE_STEPS = 60;
const curveXs = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => i / CURVE_STEPS);

const CURVE_PATH = curveXs
  .map((x, i) => `${i === 0 ? "M" : "L"}${r2(px(x))},${r2(py(fit(x)))}`)
  .join(" ");

/** Band half-width widens toward the edges, like a real confidence interval. */
const bandHalf = (x: number): number => 0.05 + 0.09 * (x - 0.5) ** 2 * 4;

const BAND_PATH = [
  ...curveXs.map(
    (x, i) => `${i === 0 ? "M" : "L"}${r2(px(x))},${r2(py(fit(x) + bandHalf(x)))}`,
  ),
  ...[...curveXs]
    .reverse()
    .map((x) => `L${r2(px(x))},${r2(py(fit(x) - bandHalf(x)))}`),
  "Z",
].join(" ");

interface Point {
  cx: string;
  cy: string;
  outlier: boolean;
}

const POINTS: Point[] = Array.from({ length: N_POINTS }, (_, i) => {
  const x = 0.03 + (i / (N_POINTS - 1)) * 0.94 + noise(i + 100) * 0.012;
  const outlier = i === 6 || i === 17;
  const y = fit(x) + noise(i) * (outlier ? 0.2 : 0.075);
  return { cx: r2(px(x)), cy: r2(py(Math.min(0.97, Math.max(0.03, y)))), outlier };
});

const X_TICKS = [0, 0.25, 0.5, 0.75, 1];
const Y_TICKS = [0, 0.25, 0.5, 0.75, 1];

/* ------------------------------------------------------------------ */

interface ChartProps {
  reduce: boolean;
  className?: string;
}

function HeroChart({ reduce, className = "" }: ChartProps) {
  const draw = (delay: number, duration: number) =>
    reduce ? { duration: 0 } : { delay, duration, ease: EASE };

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className={className}
      fill="none"
    >
      <defs>
        <linearGradient id="hero-band" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.04" />
          <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.14" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.04" />
        </linearGradient>
        <filter id="hero-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Gridlines + tick labels */}
      <g stroke="var(--grid)" strokeWidth="1">
        {Y_TICKS.slice(1).map((t) => (
          <line key={`gy${t}`} x1={PLOT.left} x2={PLOT.right} y1={py(t)} y2={py(t)} />
        ))}
        {X_TICKS.slice(1).map((t) => (
          <line key={`gx${t}`} x1={px(t)} x2={px(t)} y1={PLOT.top} y2={PLOT.bottom} />
        ))}
      </g>
      <g
        fill="var(--muted)"
        fontSize="10"
        className="font-mono"
      >
        {X_TICKS.map((t) => (
          <text key={`tx${t}`} x={px(t)} y={PLOT.bottom + 18} textAnchor="middle">
            {t.toFixed(2)}
          </text>
        ))}
        {Y_TICKS.map((t) => (
          <text key={`ty${t}`} x={PLOT.left - 8} y={py(t) + 3} textAnchor="end">
            {t.toFixed(1)}
          </text>
        ))}
        <text x={PLOT.right} y={PLOT.top - 8} textAnchor="end" fill="var(--accent)">
          ŷ = σ(β₀ + β₁x)
        </text>
      </g>

      {/* Axes draw in */}
      <motion.path
        d={`M${PLOT.left},${PLOT.top} V${PLOT.bottom} H${PLOT.right}`}
        stroke="var(--muted)"
        strokeOpacity="0.6"
        strokeWidth="1.5"
        strokeLinecap="round"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={draw(0.1, 0.7)}
      />

      {/* Confidence band */}
      <motion.path
        d={BAND_PATH}
        fill="url(#hero-band)"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={draw(0.9, 0.8)}
      />

      {/* Scatter points */}
      <g>
        {POINTS.map((p, i) => (
          <motion.circle
            key={i}
            cx={p.cx}
            cy={p.cy}
            r={p.outlier ? 4.5 : 3.5}
            fill={p.outlier ? "var(--bg)" : "var(--text)"}
            fillOpacity={p.outlier ? 1 : 0.55}
            stroke={p.outlier ? "var(--accent)" : "var(--bg)"}
            strokeWidth={p.outlier ? 1.5 : 1}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
            initial={reduce ? false : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={
              reduce
                ? { duration: 0 }
                : {
                    delay: 0.35 + i * 0.03,
                    type: "spring",
                    stiffness: 500,
                    damping: 18,
                  }
            }
          />
        ))}
      </g>

      {/* Fitted curve draws itself */}
      <motion.path
        d={CURVE_PATH}
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#hero-glow)"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={draw(0.6, 0.9)}
      />

      {/* Live "cursor" dot riding the curve end */}
      <motion.circle
        cx={px(1)}
        cy={py(fit(1))}
        r="5"
        fill="var(--accent)"
        initial={reduce ? false : { opacity: 0, scale: 0 }}
        animate={{ opacity: 1, scale: 1 }}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
        transition={draw(1.45, 0.35)}
      />
      {!reduce && (
        <motion.circle
          cx={px(1)}
          cy={py(fit(1))}
          r="5"
          stroke="var(--accent)"
          strokeWidth="1.5"
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          initial={{ opacity: 0, scale: 1 }}
          animate={{ opacity: [0, 0.8, 0], scale: [1, 1, 3] }}
          transition={{ delay: 1.8, duration: 2, repeat: Infinity, ease: "easeOut" }}
        />
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ */

interface HeroContentProps {
  reduce: boolean;
}

function HeroContent({ reduce }: HeroContentProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const contentY = useTransform(scrollYProgress, [0, 1], [0, 140]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.6], [1, 0]);
  const chartY = useTransform(scrollYProgress, [0, 1], [0, -60]);
  const chartScale = useTransform(scrollYProgress, [0, 1], [1, 0.92]);

  const words = site.name.split(" ");
  const wordsEnd = 0.25 + words.length * 0.12;

  const headline: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.12, delayChildren: 0.25 } },
  };
  const word: Variants = {
    hidden: { opacity: 0, y: "0.5em", filter: "blur(12px)" },
    visible: {
      opacity: 1,
      y: "0em",
      filter: "blur(0px)",
      transition: { duration: 0.7, ease: EASE },
    },
  };
  const fadeUp = (delay: number) => ({
    initial: reduce ? (false as const) : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: reduce ? { duration: 0 } : { delay, duration: 0.6, ease: EASE },
  });

  return (
    <div
      ref={ref}
      className="relative mx-auto grid min-h-[calc(100svh-4rem)] w-full max-w-6xl items-center gap-10 px-6 pb-24 pt-12 md:grid-cols-[1.15fr_1fr]"
    >
      {/* Chart: behind content on mobile, right column on desktop */}
      <motion.div
        aria-hidden="true"
        style={reduce ? undefined : { y: chartY, scale: chartScale }}
        className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-full max-w-lg -translate-y-1/2 px-6 opacity-25 md:static md:order-2 md:max-w-none md:translate-y-0 md:px-0 md:opacity-100"
      >
        <HeroChart reduce={reduce} className="h-auto w-full" />
      </motion.div>

      <motion.div
        style={reduce ? undefined : { y: contentY, opacity: contentOpacity }}
        className="relative z-10 md:order-1"
      >
        <motion.p
          {...fadeUp(0)}
          className="mb-6 inline-flex items-center gap-2 rounded-2xl border border-border bg-surface/60 px-3 py-1 font-mono text-xs text-muted backdrop-blur-sm sm:rounded-full sm:text-sm"
        >
          <span aria-hidden="true" className="text-accent">
            &gt;_
          </span>
          {site.hero.role}
        </motion.p>

        <motion.h1
          variants={headline}
          initial={reduce ? false : "hidden"}
          animate="visible"
          className="text-5xl font-bold leading-[1.02] tracking-tight text-text sm:text-6xl lg:text-7xl xl:text-8xl"
        >
          {words.map((w, i) => (
            <Fragment key={`${w}-${i}`}>
              <span className="inline-block overflow-hidden pb-[0.1em] align-bottom">
                <motion.span variants={word} className="inline-block">
                  {w}
                </motion.span>
              </span>
              {i < words.length - 1 && " "}
            </Fragment>
          ))}
          <motion.span
            aria-hidden="true"
            variants={word}
            className="inline-block text-accent"
          >
            .
          </motion.span>
        </motion.h1>

        <motion.p
          {...fadeUp(wordsEnd + 0.1)}
          className="mt-6 max-w-xl text-lg leading-relaxed text-muted sm:text-xl"
        >
          {site.hero.tagline}
        </motion.p>

        <motion.div
          {...fadeUp(wordsEnd + 0.3)}
          className="mt-10 flex flex-wrap gap-4"
        >
          <a
            href={site.hero.primaryCta.href}
            className="group inline-flex items-center gap-2 rounded-lg bg-accent px-6 py-3 font-semibold text-bg shadow-[0_0_24px_-6px_var(--accent)] transition hover:bg-accent-strong hover:shadow-[0_0_32px_-4px_var(--accent)]"
          >
            {site.hero.primaryCta.label}
            <span
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-1"
            >
              →
            </span>
          </a>
          <a
            href={site.hero.secondaryCta.href}
            className="inline-flex items-center gap-2 rounded-lg border border-accent/50 px-6 py-3 font-semibold text-accent transition hover:border-accent hover:bg-accent/10"
          >
            {site.hero.secondaryCta.label}
          </a>
        </motion.div>
      </motion.div>

      {/* Scroll cue */}
      <motion.a
        href={`#${SCROLL_TARGET.id}`}
        aria-label={site.a11y.scrollTo(SCROLL_TARGET.label)}
        {...fadeUp(wordsEnd + 0.6)}
        className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2 rounded-full border border-border p-3 text-muted transition-colors hover:border-accent hover:text-accent"
      >
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          animate={reduce ? undefined : { y: [0, 5, 0], opacity: [0.6, 1, 0.6] }}
          transition={
            reduce
              ? undefined
              : { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
          }
        >
          <path d="M12 5v14M6 13l6 6 6-6" />
        </motion.svg>
      </motion.a>
    </div>
  );
}

export default function Hero() {
  const reduce = usePrefersReducedMotion();

  return (
    <section
      id="top"
      data-section="Hero"
      aria-label={site.a11y.heroRegion}
      className="relative isolate overflow-hidden"
    >
      <GridBackdrop />
      {/* Remount in final state once a reduced-motion preference is known. */}
      <HeroContent key={reduce ? "static" : "animated"} reduce={reduce} />
    </section>
  );
}
