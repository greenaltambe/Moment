/**
 * "Reduce motion" in Moment's settings must reach every page that initializes the theme,
 * including the pause and block pages.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const attributes = new Map<string, string>();
const storageListeners: Array<(changes: any, area: string) => void> = [];
let settings = { theme: 'light', reducedMotion: true };

(globalThis as any).document = {
  documentElement: {
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name),
    style: { setProperty() {}, removeProperty() {} },
  },
};
(globalThis as any).chrome = {
  runtime: { sendMessage: (_message: unknown, done: (res: any) => void) => done({ success: true, data: settings }) },
  storage: {
    onChanged: {
      addListener: (fn: (changes: any, area: string) => void) => storageListeners.push(fn),
      removeListener() {},
    },
  },
};

const { initTheme } = await import('../../dist/chrome/ui/theme.js');

describe('Reduce motion setting', () => {
  it('marks the page when the setting is on, and follows later changes', () => {
    initTheme();
    assert.equal(attributes.get('data-reduced-motion'), 'true');

    settings = { theme: 'light', reducedMotion: false };
    storageListeners.forEach((fn) => fn({ moment_state: { newValue: { settings } } }, 'local'));
    assert.equal(attributes.has('data-reduced-motion'), false);
  });
});
