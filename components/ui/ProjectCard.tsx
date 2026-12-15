"use client";

import Image from "next/image";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import type { ReactNode } from "react";
import type { Project, ProjectLinkKind, ProjectMotif } from "@/content/site";
import { ExternalIcon, GitHubIcon, ImageIcon } from "@/components/ui/Icons";

const ACCENT_RGB = "34, 211, 238";

const cardVariants: Variants = {
  rest: {
    y: 0,
    borderColor: "rgba(255, 255, 255, 0.08)",
    boxShadow: `0 0 0 0 rgba(${ACCENT_RGB}, 0), 0 0 0 0 rgba(${ACCENT_RGB}, 0)`,
  },
  hover: {
    y: -6,
    borderColor: `rgba(${ACCENT_RGB}, 0.55)`,
    boxShadow: `0 0 0 1px rgba(${ACCENT_RGB}, 0.25), 0 18px 48px -16px rgba(${ACCENT_RGB}, 0.45)`,
    transition: { type: "spring", stiffness: 300, damping: 22 },
  },
};

const thumbVariants: Variants = {
  rest: { scale: 1 },
  hover: { scale: 1.06, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

/* ---------- Generated motif thumbnails ---------- */

const NODES: ReadonlyArray<readonly [number, number]> = [
  [48, 40], [110, 28], [170, 62], [236, 34], [284, 82],
  [70, 112], [140, 120], [210, 116], [262, 150], [30, 150], [120, 160],
];
const EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 2], [6, 7],
  [7, 4], [7, 8], [5, 9], [9, 10], [10, 6], [2, 7], [1, 6],
];
const HUBS = new Set([2, 6]);

function NetworkMotif() {
  return (
    <g>
      {EDGES.map(([a, b], i) => (
        <line
          key={i}
          x1={NODES[a][0]}
          y1={NODES[a][1]}
          x2={NODES[b][0]}
          y2={NODES[b][1]}
          stroke="var(--accent)"
          strokeOpacity={HUBS.has(a) || HUBS.has(b) ? 0.55 : 0.22}
          strokeWidth={1.25}
        />
      ))}
      {NODES.map(([x, y], i) =>
        HUBS.has(i) ? (
          <g key={i}>
            <circle cx={x} cy={y} r={14} fill="var(--accent)" fillOpacity={0.12} />
            <circle cx={x} cy={y} r={6} fill="var(--accent)" />
          </g>
        ) : (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={4}
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth={1.5}
          />
        ),
      )}
    </g>
  );
}

function ChartMotif() {
  const bars = [52, 78, 64, 96, 84];
  return (
    <g>
      {/* axes */}
      <line x1={36} y1={156} x2={300} y2={156} stroke="var(--muted)" strokeOpacity={0.5} />
      <line x1={36} y1={20} x2={36} y2={156} stroke="var(--muted)" strokeOpacity={0.5} />
      {/* feasible region */}
      <polygon
        points="36,156 36,70 96,46 176,78 214,156"
        fill="var(--accent)"
        fillOpacity={0.14}
        stroke="var(--accent)"
        strokeOpacity={0.7}
        strokeWidth={1.25}
      />
      {/* constraint lines */}
      <line x1={20} y1={76} x2={200} y2={4} stroke="var(--accent)" strokeOpacity={0.25} strokeDasharray="4 4" />
      <line x1={60} y1={20} x2={240} y2={176} stroke="var(--accent)" strokeOpacity={0.25} strokeDasharray="4 4" />
      {/* objective + optimum */}
      <line x1={60} y1={12} x2={196} y2={100} stroke="var(--text)" strokeOpacity={0.35} strokeDasharray="2 5" />
      <circle cx={96} cy={46} r={10} fill="var(--accent)" fillOpacity={0.18} />
      <circle cx={96} cy={46} r={4} fill="var(--accent)" />
      {/* goal deviation bars */}
      {bars.map((h, i) => (
        <rect
          key={i}
          x={226 + i * 15}
          y={156 - h}
          width={9}
          height={h}
          rx={1.5}
          fill="var(--accent)"
          fillOpacity={0.25 + i * 0.12}
        />
      ))}
    </g>
  );
}

function CameraMotif() {
  const cx = 160;
  const cy = 90;
  const blades = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i;
    const r = 52;
    const x1 = cx + r * Math.cos(a);
    const y1 = cy + r * Math.sin(a);
    const x2 = cx + 18 * Math.cos(a + 1.2);
    const y2 = cy + 18 * Math.sin(a + 1.2);
    return `M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`;
  });
  return (
    <g>
      {/* film strip frames */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={`f${i}`}
          x={8 + i * 52}
          y={14}
          width={44}
          height={22}
          rx={2}
          fill="none"
          stroke="var(--muted)"
          strokeOpacity={0.35}
        />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={`b${i}`}
          x={8 + i * 52}
          y={144}
          width={44}
          height={22}
          rx={2}
          fill={i === 3 ? "var(--accent)" : "none"}
          fillOpacity={i === 3 ? 0.2 : 0}
          stroke={i === 3 ? "var(--accent)" : "var(--muted)"}
          strokeOpacity={i === 3 ? 0.8 : 0.35}
        />
      ))}
      {/* aperture */}
      <circle cx={cx} cy={cy} r={56} fill="var(--accent)" fillOpacity={0.06} stroke="var(--accent)" strokeOpacity={0.6} strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={44} fill="none" stroke="var(--accent)" strokeOpacity={0.25} />
      {blades.map((d, i) => (
        <path key={i} d={d} stroke="var(--accent)" strokeOpacity={0.55} strokeWidth={1.25} />
      ))}
      <circle cx={cx} cy={cy} r={18} fill="var(--bg)" stroke="var(--accent)" strokeWidth={1.5} />
      <circle cx={cx - 6} cy={cy - 6} r={3} fill="var(--accent)" fillOpacity={0.7} />
      {/* focus brackets */}
      <path d="M86,54 v-10 h10 M234,54 v-10 h-10 M86,126 v10 h10 M234,126 v10 h-10" fill="none" stroke="var(--text)" strokeOpacity={0.4} />
    </g>
  );
}

function MotifThumbnail({ motif }: { motif: ProjectMotif }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
    >
      <defs>
        <pattern id={`grid-${motif}`} width={20} height={20} patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="var(--grid)" strokeWidth={1} />
        </pattern>
        <radialGradient id={`glow-${motif}`} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.18} />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={320} height={180} fill="var(--bg)" />
      <rect width={320} height={180} fill={`url(#grid-${motif})`} />
      <rect width={320} height={180} fill={`url(#glow-${motif})`} />
      {motif === "network" && <NetworkMotif />}
      {motif === "chart" && <ChartMotif />}
      {motif === "camera" && <CameraMotif />}
    </svg>
  );
}

/* ---------- Card ---------- */

const LINK_ICON: Record<ProjectLinkKind, (props: { className?: string }) => ReactNode> = {
  github: GitHubIcon,
  demo: ExternalIcon,
  gallery: ImageIcon,
};

interface ProjectCardProps {
  project: Project;
  /** Zero-based position, shown as a mono index label. */
  index: number;
}

export default function ProjectCard({ project, index }: ProjectCardProps) {
  const reduce = useReducedMotion();
  const headingId = `project-${project.slug}`;

  return (
    <motion.article
      aria-labelledby={headingId}
      variants={reduce ? undefined : cardVariants}
      initial={reduce ? undefined : "rest"}
      animate={reduce ? undefined : "rest"}
      whileHover={reduce ? undefined : "hover"}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface motion-reduce:transition-colors motion-reduce:hover:border-accent/60 motion-reduce:focus-within:border-accent/60"
    >
      <div className="relative aspect-[16/9] overflow-hidden border-b border-border">
        <motion.div
          variants={reduce ? undefined : thumbVariants}
          className="absolute inset-0"
        >
          {project.thumbnail ? (
            <Image
              src={project.thumbnail.src}
              alt={project.thumbnail.alt}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover"
            />
          ) : (
            <MotifThumbnail motif={project.motif} />
          )}
        </motion.div>
        <span className="absolute left-3 top-3 rounded bg-bg/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted backdrop-blur">
          P.{String(index + 1).padStart(2, "0")}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <h3 id={headingId} className="text-lg font-semibold leading-snug text-text">
          {project.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">{project.summary}</p>

        <ul aria-label="Tags" className="mt-5 flex flex-wrap gap-2">
          {project.tags.map((tag) => (
            <li
              key={tag}
              className="rounded border border-border bg-bg/60 px-2 py-1 font-mono text-[11px] text-accent"
            >
              {tag}
            </li>
          ))}
        </ul>

        {project.links.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-4 pt-6">
            {project.links.map((link) => {
              const Icon = LINK_ICON[link.kind];
              return (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${link.label}: ${project.title} (opens in a new tab)`}
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-muted transition-colors hover:text-accent"
                >
                  <Icon className="h-4 w-4" />
                  {link.label}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </motion.article>
  );
}
