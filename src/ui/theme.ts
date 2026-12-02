/**
 * Moment Design System: theme runtime.
 * Chooses which of the hand-tuned themes in theme.css is showing, follows the operating
 * system's light/dark preference, and keeps every open Moment page in step.
 *
 * No colors are computed here: this only sets the data-palette and data-effective-theme
 * attributes that theme.css reacts to.
 */

import { DEFAULT_PALETTE_ID, PaletteId, ThemeSetting, readLegacyAppearance, sanitizePaletteId } from '../shared/themes.js';

declare const chrome: any;

export type { ThemeSetting };
export type EffectiveTheme = 'light' | 'dark';

export const VALID_THEMES: readonly ThemeSetting[] = ['system', 'light', 'dark'];

/**
 * Type-guard validating whether a value is a recognized ThemeSetting.
 */
export function isValidThemeSetting(value: unknown): value is ThemeSetting {
  return typeof value === 'string' && VALID_THEMES.includes(value as ThemeSetting);
}

/**
 * Pure function resolving the visual theme from the user's setting and the operating system.
 * "system" follows the system. The retired "sepia" setting counts as light; anything else
 * unrecognized follows the system.
 */
export function resolveEffectiveTheme(
  setting: ThemeSetting | string | null | undefined,
  systemPrefersDark: boolean
): EffectiveTheme {
  switch (setting) {
    case 'light':
    case 'sepia':
      return 'light';
    case 'dark':
      return 'dark';
    case 'system':
    default:
      return systemPrefersDark ? 'dark' : 'light';
  }
}

/**
 * Detects whether the current browser / OS environment prefers dark mode.
 */
export function getSystemPrefersDark(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

let activeSetting: ThemeSetting = 'system';
let activePalette: PaletteId = DEFAULT_PALETTE_ID;

/** Remembers the chosen theme (applied on the next applyTheme). */
export function setPalette(id: unknown): void {
  activePalette = sanitizePaletteId(id);
}

/**
 * Applies the given appearance to the element (defaults to document.documentElement).
 * Sets data-theme (the setting), data-effective-theme (light or dark) and data-palette.
 */
export function applyTheme(
  setting: ThemeSetting | string | null | undefined,
  rootEl?: HTMLElement | null
): EffectiveTheme {
  const targetEl = rootEl || (typeof document !== 'undefined' ? document.documentElement : null);
  const normalizedSetting: ThemeSetting = readLegacyAppearance({ theme: setting }).theme;
  activeSetting = normalizedSetting;

  const effective = resolveEffectiveTheme(normalizedSetting, getSystemPrefersDark());

  if (targetEl) {
    targetEl.setAttribute('data-theme', normalizedSetting);
    targetEl.setAttribute('data-effective-theme', effective);
    targetEl.setAttribute('data-palette', activePalette);
  }

  return effective;
}

/**
 * Marks the page when "Reduce motion" is on in Moment's settings. Styles and scripts read the
 * attribute; the operating system's own preference is handled separately by media queries.
 */
export function applyReducedMotion(reduced: unknown, rootEl?: HTMLElement | null): void {
  const targetEl = rootEl || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!targetEl) return;
  if (reduced === true) {
    targetEl.setAttribute('data-reduced-motion', 'true');
  } else {
    targetEl.removeAttribute?.('data-reduced-motion');
  }
}

// The last saved appearance, so a page can paint in the right theme before the background replies
const APPEARANCE_CACHE_KEY = 'momentAppearance';

function rememberAppearance(settings: any): void {
  try {
    const { theme, palette, reducedMotion } = settings;
    localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify({ theme, palette, reducedMotion }));
  } catch {
    // Storage can be unavailable; the page then waits for the background as before
  }
}

function recallAppearance(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(APPEARANCE_CACHE_KEY) || 'null');
    if (!saved) return;
    setPalette(saved.palette);
    applyReducedMotion(saved.reducedMotion);
    if (isValidThemeSetting(saved.theme)) activeSetting = saved.theme;
  } catch {
    // Nothing usable cached
  }
}

/**
 * Initializes theme management on the current page:
 * 1. Immediately applies the last saved appearance (or the system preference) as a baseline.
 * 2. Fetches saved user settings asynchronously and applies them.
 * 3. Registers listeners for OS preference shifts (prefers-color-scheme).
 * 4. Registers listeners for runtime storage changes (cross-tab synchronization).
 *
 * @returns Teardown function to deregister listeners.
 */
export function initTheme(
  onThemeChange?: (effective: EffectiveTheme, setting: ThemeSetting) => void
): () => void {
  // 1. Baseline application
  recallAppearance();
  const initialEffective = applyTheme(activeSetting);
  if (onThemeChange) onThemeChange(initialEffective, activeSetting);

  // 2. Fetch authoritative setting from background
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (res: any) => {
      if (res?.success && res.data?.theme) {
        rememberAppearance(res.data);
        applyReducedMotion(res.data.reducedMotion);
        setPalette(res.data.palette);
        const effective = applyTheme(res.data.theme);
        if (onThemeChange) onThemeChange(effective, res.data.theme);
      }
    });
  }

  // 3. Listen to OS prefers-color-scheme changes
  let mediaListener: ((e: MediaQueryListEvent) => void) | null = null;
  let mql: MediaQueryList | null = null;

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mql = window.matchMedia('(prefers-color-scheme: dark)');
    mediaListener = () => {
      if (activeSetting === 'system') {
        const effective = applyTheme('system');
        if (onThemeChange) onThemeChange(effective, 'system');
      }
    };
    mql.addEventListener('change', mediaListener);
  }

  // 4. Listen to storage changes (e.g., user saves a new theme in the Options tab)
  const storageListener = (changes: any, areaName: string) => {
    if (areaName === 'local' && changes.moment_state?.newValue?.settings?.theme) {
      const newSettings = changes.moment_state.newValue.settings;
      rememberAppearance(newSettings);
      applyReducedMotion(newSettings.reducedMotion);
      setPalette(newSettings.palette);
      const newTheme = newSettings.theme;
      const effective = applyTheme(newTheme);
      if (onThemeChange) onThemeChange(effective, newTheme);
    }
  };

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(storageListener);
  }

  // Return cleanup function
  return () => {
    if (mql && mediaListener) {
      mql.removeEventListener('change', mediaListener);
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(storageListener);
    }
  };
}
