/** True when the person has asked their device for less movement. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Smooth scrolling, unless the person has asked for less movement. */
export function smooth(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}
