/**
 * Per-tab trail of recently committed web pages, used by "Go Back" / "Turn Back".
 *
 * The gate pages cannot rely on history.back(): depending on load timing, redirects and in-page
 * navigation, the blocked URL may still be the previous history entry. The trail lives in
 * storage.session (memory only), so browsing history is never written to disk.
 */

import '../shared/types.js';
import { isSafeDestination } from '../shared/urls.js';
import { appendToTrail } from '../core/navigation-trail.js';

const STORAGE_PREFIX = 'trail_';

const memory = new Map<number, string[]>();
let queue: Promise<void> = Promise.resolve();

function sessionArea(): any {
  return typeof chrome !== 'undefined' ? chrome.storage?.session : undefined;
}

export async function readTrail(tabId: number): Promise<string[]> {
  await queue;
  return load(tabId);
}

async function load(tabId: number): Promise<string[]> {
  const area = sessionArea();
  if (!area) return memory.get(tabId) || [];
  const key = STORAGE_PREFIX + tabId;
  return new Promise((resolve) => area.get(key, (items: any) => resolve(items?.[key] || [])));
}

export function recordVisit(tabId: number, url: string): Promise<void> {
  if (!isSafeDestination(url)) return queue;
  // Serialized so that quick successive navigations cannot overwrite each other.
  queue = queue.then(async () => {
    const trail = appendToTrail(await load(tabId), url);
    const area = sessionArea();
    if (!area) {
      memory.set(tabId, trail);
      return;
    }
    await new Promise<void>((resolve) => area.set({ [STORAGE_PREFIX + tabId]: trail }, () => resolve()));
  });
  return queue;
}

export function clearTrail(tabId: number): void {
  memory.delete(tabId);
  sessionArea()?.remove(STORAGE_PREFIX + tabId);
}
