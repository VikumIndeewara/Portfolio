"use client";

import { motion, type Variants } from "framer-motion";
import { site, type SkillGroup } from "@/content/site";
import { Stagger, StaggerItem } from "@/components/ui/Reveal";
import SectionHeading from "@/components/ui/SectionHeading";
import { usePrefersReducedMotion } from "@/components/ui/usePrefersReducedMotion";

const chipList: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.07, delayChildren: 0.25 } },
};

const chip: Variants = {
  hidden: { opacity: 0, scale: 0.6 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { type: "spring", stiffness: 420, damping: 18 },
  },
};

const CHIP_CLASS =
  "rounded-md border border-border bg-bg/70 px-3 py-1.5 font-mono text-xs text-text transition-colors hover:border-accent/60 hover:text-accent";

function Chips({ skills }: { skills: string[] }) {
  // Hydration-safe: animated on first paint, swaps to static chips if reduced.
  const reduce = usePrefersReducedMotion();

  if (reduce) {
    return (
      <ul className="mt-5 flex flex-wrap gap-2">
        {skills.map((skill) => (
          <li key={skill} className={CHIP_CLASS}>
            {skill}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <motion.ul
      className="mt-5 flex flex-wrap gap-2"
      variants={chipList}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.5 }}
    >
      {skills.map((skill) => (
        <motion.li key={skill} variants={chip} className={CHIP_CLASS}>
          {skill}
        </motion.li>
      ))}
    </motion.ul>
  );
}

function GroupCard({ group, index }: { group: SkillGroup; index: number }) {
  return (
    <div className="relative h-full overflow-hidden rounded-xl border border-border bg-surface p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-accent/50 to-transparent"
      />
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-base font-semibold text-text">{group.name}</h3>
        <span aria-hidden="true" className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          G.{String(index + 1).padStart(2, "0")} · n={group.skills.length}
        </span>
      </div>
      <Chips skills={group.skills} />
    </div>
  );
}

export default function Skills() {
  return (
    <section
      id="skills"
      data-section="Skills"
      aria-labelledby="skills-heading"
      className="relative mx-auto w-full max-w-6xl px-6 py-24 md:py-32"
    >
      <SectionHeading id="skills" title={site.skillsSection.heading} headingId="skills-heading" />

      <Stagger
        as="ul"
        stagger={0.1}
        className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
      >
        {site.skills.map((group, i) => (
          <StaggerItem as="li" key={group.name} className="h-full">
            <GroupCard group={group} index={i} />
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
