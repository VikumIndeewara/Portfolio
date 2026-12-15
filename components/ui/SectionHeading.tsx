import { site, type SectionId } from "@/content/site";
import Reveal from "@/components/ui/Reveal";

interface SectionHeadingProps {
  id: SectionId;
  title: string;
  /** Element id for the heading, for aria-labelledby on the section. */
  headingId: string;
  className?: string;
  /** "display" renders a larger heading with an accent full stop (Contact). */
  variant?: "default" | "display";
}

const TITLE_CLASS: Record<NonNullable<SectionHeadingProps["variant"]>, string> = {
  default: "text-3xl sm:text-4xl md:text-5xl",
  display: "text-5xl sm:text-6xl md:text-7xl",
};

/** Mono index label ("02 / Projects") above a bold section heading. */
export default function SectionHeading({
  id,
  title,
  headingId,
  className = "",
  variant = "default",
}: SectionHeadingProps) {
  const index = site.nav.findIndex((link) => link.id === id) + 1;
  const label = site.nav.find((link) => link.id === id)?.label ?? title;

  return (
    <Reveal className={className}>
      <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.2em] text-accent">
        <span>
          {String(index).padStart(2, "0")} / {label}
        </span>
        <span aria-hidden="true" className="h-px w-12 bg-accent/40" />
      </p>
      <h2
        id={headingId}
        className={`mt-3 font-bold tracking-tight text-text ${TITLE_CLASS[variant]}`}
      >
        {title}
        {variant === "display" && <span className="text-accent">.</span>}
      </h2>
    </Reveal>
  );
}
