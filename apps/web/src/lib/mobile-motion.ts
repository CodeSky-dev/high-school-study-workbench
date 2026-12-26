/** Shared guards for mobile-only tactile feedback. */

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function isTouchPointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

/** Short, non-blocking haptic confirmation on touch devices. */
export function tapHaptic(duration = 8): void {
  if (!isTouchPointer() || prefersReducedMotion()) return;
  if (typeof navigator.vibrate === "function") navigator.vibrate(duration);
}
