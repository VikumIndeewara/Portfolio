"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import type { ReactNode } from "react";

export type RevealDirection = "up" | "left" | "right";

const OFFSET = 24;
const EASE = [0.22, 1, 0.36, 1] as const;

function hiddenFor(direction: RevealDirection) {
  switch (direction) {
    case "left":
      return { opacity: 0, x: -OFFSET };
    case "right":
      return { opacity: 0, x: OFFSET };
    default:
      return { opacity: 0, y: OFFSET };
  }
}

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
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={hiddenFor(direction)}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, ease: EASE, delay }}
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
  const reduce = useReducedMotion();
  if (reduce) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  const container: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: stagger, delayChildren: delay } },
  };
  const MotionTag = motion[as];

  return (
    <MotionTag
      className={className}
      variants={container}
      initial="hidden"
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
  const reduce = useReducedMotion();
  if (reduce) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  const item: Variants = {
    hidden: hiddenFor(direction),
    visible: {
      opacity: 1,
      x: 0,
      y: 0,
      transition: { duration: 0.5, ease: EASE },
    },
  };
  const MotionTag = motion[as];

  return (
    <MotionTag className={className} variants={item}>
      {children}
    </MotionTag>
  );
}
