/**
 * The optional tab limit: the decision rules, and carrying the setting through storage and import.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideNewTab,
  sanitizeTabLimit,
  MIN_TAB_LIMIT,
  MAX_TAB_LIMIT,
  BURST_SIZE,
} from '../../dist/chrome/core/tab-limit.js';
import { migrateStorageState } from '../../dist/chrome/storage/migrations.js';
import { validateImportPayload } from '../../dist/chrome/core/validation/rules.js';
import { DEFAULT_USER_SETTINGS } from '../../dist/chrome/storage/schema.js';

const base = {
  limit: 5,
  openCount: 6,
  isExtensionPage: false,
  discarded: false,
  recentCreations: [10_000],
  now: 10_000,
  startupGraceUntil: 0,
};

describe('Tab limit decisions', () => {
  it('is off by default', () => {
    assert.equal(DEFAULT_USER_SETTINGS.tabLimit, null);
    assert.equal(decideNewTab({ ...base, limit: null }), 'allow');
  });

  it('allows tabs up to the limit and closes the one that goes over', () => {
    assert.equal(decideNewTab({ ...base, openCount: 5 }), 'allow');
    assert.equal(decideNewTab({ ...base, openCount: 6 }), 'close');
  });

  it("never closes Moment's own pages or tabs the browser restored asleep", () => {
    assert.equal(decideNewTab({ ...base, isExtensionPage: true }), 'allow');
    assert.equal(decideNewTab({ ...base, discarded: true }), 'allow');
  });

  it('leaves tabs alone while the browser is starting up', () => {
    assert.equal(decideNewTab({ ...base, startupGraceUntil: 20_000 }), 'allow');
    assert.equal(decideNewTab({ ...base, startupGraceUntil: 9_000 }), 'close');
  });

  it('does not enforce on a burst of tabs opened at once', () => {
    const burst = Array.from({ length: BURST_SIZE }, (_, i) => 9_000 + i * 100);
    assert.equal(decideNewTab({ ...base, recentCreations: burst }), 'allow');
    assert.equal(decideNewTab({ ...base, recentCreations: [1_000, 2_000, 10_000] }), 'close');
  });
});

describe('Tab limit setting', () => {
  it('keeps whole numbers in range and treats anything else as off', () => {
    assert.equal(sanitizeTabLimit(8), 8);
    assert.equal(sanitizeTabLimit(8.6), 9);
    assert.equal(sanitizeTabLimit(0), MIN_TAB_LIMIT);
    assert.equal(sanitizeTabLimit(500), MAX_TAB_LIMIT);
    for (const bad of [null, undefined, 'ten', NaN, Infinity, {}]) assert.equal(sanitizeTabLimit(bad), null);
  });

  it('survives storage migration and import, and old data simply has no limit', () => {
    const kept: any = migrateStorageState({ schemaVersion: 3, settings: { tabLimit: 12 }, collections: {} } as any);
    assert.equal(kept.settings.tabLimit, 12);
    const old: any = migrateStorageState({ schemaVersion: 3, settings: { theme: 'dark' }, collections: {} } as any);
    assert.equal(old.settings.tabLimit, null);

    const imported = validateImportPayload({
      schemaVersion: 3, exportedAt: Date.now(), collections: {}, settings: { tabLimit: 7 },
    });
    assert.equal(imported.valid, true);
    assert.equal((imported.sanitized?.settings as any)?.tabLimit, 7);
  });
});
