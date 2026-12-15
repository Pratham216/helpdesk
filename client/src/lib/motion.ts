import type { Transition, Variants } from "motion/react";

export const spring: Transition = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 };
export const ease: Transition = { duration: 0.22, ease: [0.22, 1, 0.36, 1] };

/** Page enter/exit. */
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  enter: { opacity: 1, y: 0, transition: { ...ease, duration: 0.28 } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.15 } },
};

/** Parent that staggers its children in. */
export const listVariants: Variants = {
  initial: {},
  enter: { transition: { staggerChildren: 0.035, delayChildren: 0.04 } },
};

export const itemVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  enter: { opacity: 1, y: 0, transition: ease },
};
