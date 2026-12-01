/**
 * Moment Core: pure helpers for a tab's trail of visited pages.
 */

const MAX_TRAIL_LENGTH = 20;

/** Appends a visited URL (newest last), keeping one copy of each and a bounded length. */
export function appendToTrail(trail: readonly string[], url: string): string[] {
  return [...trail.filter((entry) => entry !== url), url].slice(-MAX_TRAIL_LENGTH);
}

/** The most recently visited URL that is safe to return to, or null if there is none. */
export function findReturnUrl(trail: readonly string[], isAllowed: (url: string) => boolean): string | null {
  for (let i = trail.length - 1; i >= 0; i--) {
    if (isAllowed(trail[i])) return trail[i];
  }
  return null;
}
