import Image from "next/image";
import { site } from "@/content/site";
import Reveal from "@/components/ui/Reveal";
import SectionHeading from "@/components/ui/SectionHeading";

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Decorative monogram over a grid, shown when no headshot is set. */
function MonogramPlaceholder({ name }: { name: string }) {
  return (
    <div
      role="img"
      aria-label={site.a11y.monogram(name)}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-surface"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--grid) 1px, transparent 1px), linear-gradient(to bottom, var(--grid) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 200 200"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
      >
        <polyline
          points="0,170 30,150 60,158 90,120 120,128 150,84 180,92 200,60"
          fill="none"
          stroke="var(--accent)"
          strokeOpacity={0.35}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div
        aria-hidden="true"
        className="absolute h-2/3 w-2/3 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, var(--accent) 0%, transparent 70%)" }}
      />
      <span
        aria-hidden="true"
        className="relative font-mono text-7xl font-bold tracking-tighter text-text sm:text-8xl"
      >
        {initialsOf(name)}
        <span className="text-accent">.</span>
      </span>
      <span
        aria-hidden="true"
        className="absolute bottom-3 left-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted"
      >
        {site.a11y.portraitCaption}
      </span>
    </div>
  );
}

export default function About() {
  const { about, name } = site;

  return (
    <section
      id="about"
      data-section="About"
      aria-labelledby="about-heading"
      className="relative mx-auto w-full max-w-6xl px-6 py-24 md:py-32"
    >
      <SectionHeading id="about" title={about.heading} headingId="about-heading" />

      <div className="mt-12 grid items-start gap-12 md:grid-cols-[1.4fr_1fr] md:gap-16">
        <Reveal direction="left" className="space-y-5">
          {about.paragraphs.map((paragraph, i) => (
            <p
              key={i}
              className={
                i === 0
                  ? "text-lg leading-relaxed text-text md:text-xl"
                  : "leading-relaxed text-muted"
              }
            >
              {paragraph}
            </p>
          ))}

          <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border border-border bg-border font-mono text-sm sm:grid-cols-3">
            {about.facts.map((fact) => (
              <div key={fact.label} data-tour-target="" className="bg-bg p-4">
                <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">
                  {fact.label}
                </dt>
                <dd className="mt-2 text-text">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <Reveal direction="right" delay={0.1}>
          <div
            data-tour-target=""
            className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-xl border border-border"
          >
            {about.headshot ? (
              <Image
                src={about.headshot.src}
                alt={about.headshot.alt}
                fill
                sizes="(max-width: 768px) 90vw, 384px"
                className="object-cover"
              />
            ) : (
              <MonogramPlaceholder name={name} />
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2 border-accent"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-accent"
            />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
