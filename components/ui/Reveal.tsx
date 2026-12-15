"use client";

import { motion, type TargetAndTransition, type Variants } from "framer-motion";
import type { ReactNode } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export type RevealDirection = "up" | "left" | "right";

const OFFSET = 24;
const EASE = [0.22, 1, 0.36, 1] as const;

const SHOWN = { opacity: 1, x: 0, y: 0 } as const;

function hiddenFor(direction: RevealDirection): TargetAndTransition {
  switch (direction) {
    case "left":
      return { opacity: 0, x: -OFFSET };
    case "right":
      return { opacity: 0, x: OFFSET };
    default:
      return { opacity: 0, y: OFFSET };
  }
}

/*
 * Hydration note: the same motion element is always rendered. The server and
 * hydration pass use the animated variant (reduce === false). If the user
 * prefers reduced motion, the `key` changes right after hydration, remounting
 * the element with `initial={false}` so it renders directly in its final state.
 */

interface RevealProps {
  children: ReactNode;
  direction?: RevealDirection;
  /** Delay in seconds. */
  delay?: number;
  className?: string;
}

/** Fades/slides children in once when scrolled into view. */
export default function Reveal({
  children,
  direction = "up",
  delay = 0,
  className,
}: RevealProps) {
  const reduce = usePrefersReducedMotion();

  return (
    <motion.div
      key={reduce ? "static" : "animated"}
      className={className}
      initial={reduce ? false : hiddenFor(direction)}
      whileInView={SHOWN}
      viewport={{ once: true, amount: 0.2 }}
      transition={reduce ? { duration: 0 } : { duration: 0.6, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

interface StaggerProps {
  children: ReactNode;
  className?: string;
  /** Seconds between each child. */
  stagger?: number;
  /** Delay before the first child, in seconds. */
  delay?: number;
  as?: "div" | "ul" | "ol";
}

/** Container that reveals its StaggerItem children one after another. */
export function Stagger({
  children,
  className,
  stagger = 0.08,
  delay = 0,
  as = "div",
}: StaggerProps) {
  const reduce = usePrefersReducedMotion();

  const container: Variants = {
    hidden: {},
    visible: reduce
      ? {}
      : { transition: { staggerChildren: stagger, delayChildren: delay } },
  };
  const MotionTag = motion[as];

  return (
    <MotionTag
      key={reduce ? "static" : "animated"}
      className={className}
      variants={container}
      initial={reduce ? false : "hidden"}
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
    >
      {children}
    </MotionTag>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  direction?: RevealDirection;
  as?: "div" | "li";
}

/** Child of Stagger; animates when its parent Stagger enters view. */
export function StaggerItem({
  children,
  className,
  direction = "up",
  as = "div",
}: StaggerItemProps) {
  const reduce = usePrefersReducedMotion();

  const item: Variants = reduce
    ? { hidden: SHOWN, visible: SHOWN }
    : {
        hidden: hiddenFor(direction),
        visible: { ...SHOWN, transition: { duration: 0.5, ease: EASE } },
      };
  const MotionTag = motion[as];

  return (
    <MotionTag
      key={reduce ? "static" : "animated"}
      className={className}
      variants={item}
    >
      {children}
    </MotionTag>
  );
}
