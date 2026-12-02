/**
 * Optional tab limit: decides whether a newly opened tab is allowed.
 * Pure and browser-free, so the rules can be tested on their own.
 */

export const MIN_TAB_LIMIT = 2;
export const MAX_TAB_LIMIT = 50;
export const DEFAULT_TAB_LIMIT = 10;

/** Tabs opened in a quick burst (restoring a session, "open all bookmarks") are not enforced. */
export const BURST_WINDOW_MS = 2000;
export const BURST_SIZE = 5;

/** A saved limit is a whole number in range, or null for "no limit". */
export function sanitizeTabLimit(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(MAX_TAB_LIMIT, Math.max(MIN_TAB_LIMIT, Math.round(value)));
}

export interface NewTabContext {
  /** The saved limit, or null when the feature is off. */
  readonly limit: number | null;
  /** How many tabs are open now, including the new one. */
  readonly openCount: number;
  /** Moment's own pages (settings, pause) are never closed. */
  readonly isExtensionPage: boolean;
  /** Tabs the browser restores are created asleep; they are not new browsing. */
  readonly discarded: boolean;
  /** When tabs were created recently, newest last, including this one. */
  readonly recentCreations: readonly number[];
  readonly now: number;
  /** While the browser is starting up, restored tabs must be left alone. */
  readonly startupGraceUntil: number;
}

export type NewTabVerdict = 'allow' | 'close';

export function decideNewTab(ctx: NewTabContext): NewTabVerdict {
  if (ctx.limit === null) return 'allow';
  if (ctx.isExtensionPage || ctx.discarded) return 'allow';
  if (ctx.now < ctx.startupGraceUntil) return 'allow';
  if (ctx.openCount <= ctx.limit) return 'allow';

  const burst = ctx.recentCreations.filter((t) => ctx.now - t <= BURST_WINDOW_MS).length;
  if (burst >= BURST_SIZE) return 'allow';

  return 'close';
}
