/**
 * The six Horizon themes live in ui/theme.css as plain, baked-in colors. These tests read that
 * file and hold every theme to the same contrast rules, so a hand-tuned palette cannot
 * quietly become unreadable. They also cover carrying old appearance settings over.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PALETTES,
  DEFAULT_PALETTE_ID,
  isPaletteId,
  readLegacyAppearance,
  sanitizePaletteId,
} from '../../dist/chrome/shared/themes.js';
import { migrateStorageState } from '../../dist/chrome/storage/migrations.js';
import { validateImportPayload } from '../../dist/chrome/core/validation/rules.js';

const css = fs.readFileSync('src/ui/theme.css', 'utf8');

function luminance(hex: string): number {
  const channel = (i: number) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function tokens(selector: string, from = 0): Record<string, string> {
  const start = css.indexOf(selector, from);
  assert.ok(start >= 0, `theme.css has no block for ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  const result: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) result[m[1]] = m[2].trim();
  return result;
}

describe('Horizon themes', () => {
  for (const { id } of PALETTES) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}: text, controls and the sky are readable`, () => {
        const t = tokens(`[data-palette="${id}"][data-effective-theme="${mode}"]`);
        const check = (fg: string, bg: string, minimum = 4.5) => {
          const ratio = contrast(t[fg], t[bg]);
          assert.ok(ratio >= minimum, `${id} ${mode}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${minimum}`);
        };

        for (const surface of ['--paper', '--sheet', '--sheet-2', '--accent-soft']) {
          check('--ink', surface, 7);
          check('--ink-soft', surface);
        }
        for (const surface of ['--sheet', '--sheet-2', '--accent-soft']) check('--accent', surface);
        check('--on-accent', '--accent');
        check('--on-accent', '--accent-hover');
        for (const surface of ['--sheet', '--sheet-2', '--danger-soft']) check('--danger', surface);
        for (const surface of ['--sheet', '--sheet-2', '--warn-soft']) check('--warn', surface);
        // A text field's edge must be visible against the page and the sheet
        check('--field-line', '--sheet', 3);
        check('--field-line', '--paper', 3);

        // Headlines and the subtitle sit on the sky
        const skyTops = ['--sky-a-top', '--sky-b-top'];
        for (const sky of skyTops) check('--ink', sky);
        for (const sky of ['--sky-a-bottom', '--sky-b-bottom']) check('--ink', sky, mode === 'light' ? 4.5 : 3);

        // Three hills that can be told apart, and a sun that is not lost against the sky
        assert.equal(new Set([t['--hill-1'], t['--hill-2'], t['--hill-3']]).size, 3);
        for (const sky of ['--sky-a-top', '--sky-a-bottom']) {
          assert.ok(contrast(t['--sun'], t[sky]) >= 1.2, `${id} ${mode}: sun vanishes into ${sky}`);
        }
      });
    }
  }

  it('the default theme is Meadow, following the system', () => {
    // Both the shared tokens and the default theme open with ":root {"
    const defaults = css.indexOf('Default theme');
    const light = tokens(':root {', defaults);
    const meadowLight = tokens('[data-palette="meadow"][data-effective-theme="light"]');
    assert.equal(light['--paper'], meadowLight['--paper']);
    assert.equal(light['--accent'], meadowLight['--accent']);
    const dark = tokens(':root:not([data-effective-theme])');
    const meadowDark = tokens('[data-palette="meadow"][data-effective-theme="dark"]');
    assert.equal(dark['--paper'], meadowDark['--paper']);
    assert.equal(dark['--accent'], meadowDark['--accent']);
  });

  it('bundles the fonts it names, with their licenses', () => {
    for (const file of [
      'fraunces-latin-wght-normal.woff2',
      'fraunces-latin-wght-italic.woff2',
      'figtree-latin-wght-normal.woff2',
    ]) {
      assert.ok(css.includes(`fonts/${file}`), `theme.css does not load ${file}`);
      const bytes = fs.readFileSync(`src/ui/fonts/${file}`, 'latin1');
      assert.equal(bytes.slice(0, 4), 'wOF2', `${file} is not a woff2 file`);
    }
    for (const license of ['OFL-Fraunces.txt', 'OFL-Figtree.txt']) {
      assert.ok(/SIL OPEN FONT LICENSE/.test(fs.readFileSync(`src/ui/fonts/${license}`, 'utf8')));
    }
  });
});

describe('Carrying old appearance settings over', () => {
  it('knows the six themes and falls back to Meadow', () => {
    assert.equal(PALETTES.length, 6);
    assert.ok(isPaletteId('dusk'));
    assert.equal(sanitizePaletteId('nope'), DEFAULT_PALETTE_ID);
  });

  it('turns the retired sepia look into the Sand theme', () => {
    assert.deepEqual(readLegacyAppearance({ theme: 'sepia' }), { theme: 'light', palette: 'sand' });
  });

  it('maps an old accent color to the nearest theme, using the one for the current light or dark', () => {
    assert.equal(readLegacyAppearance({ theme: 'light', accentLight: 'gnome-purple', accentDark: 'gnome-orange' }).palette, 'dusk');
    assert.equal(readLegacyAppearance({ theme: 'dark', accentLight: 'gnome-purple', accentDark: 'gnome-orange' }).palette, 'ember');
    assert.equal(readLegacyAppearance({ theme: 'system', accentLight: 'gnome-pink' }).palette, 'blossom');
    assert.equal(readLegacyAppearance({ theme: 'light', accentLight: 'unknown' }).palette, 'meadow');
  });

  it('keeps a palette that is already chosen', () => {
    assert.deepEqual(readLegacyAppearance({ theme: 'dark', palette: 'tide', accentDark: 'gnome-orange' }), {
      theme: 'dark',
      palette: 'tide',
    });
  });

  it('migrating stored settings converts them and drops the old fields', () => {
    const migrated: any = migrateStorageState({
      schemaVersion: 3,
      settings: { theme: 'light', accentLight: 'firefox-violet', accentDark: 'moment', timeFormat: '24h' },
      collections: {},
    } as any);
    assert.equal(migrated.settings.palette, 'dusk');
    assert.equal(migrated.settings.accentLight, undefined);
  });

  it('importing an old backup converts it the same way', () => {
    const result = validateImportPayload({
      schemaVersion: 3,
      exportedAt: Date.now(),
      collections: {},
      settings: { theme: 'sepia', timeFormat: '24h' },
    });
    assert.equal(result.valid, true);
    assert.equal(result.sanitized?.settings?.theme, 'light');
    assert.equal((result.sanitized?.settings as any)?.palette, 'sand');
  });
});

describe('Schedule times follow the time format setting', () => {
  it('prints 24-hour times when asked, 12-hour otherwise', async () => {
    const { formatScheduleNaturalLanguage } = await import('../../dist/chrome/core/validation/rules.js');
    const schedule = { enabled: true, intervals: [{ days: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 1020 }] };
    assert.ok(formatScheduleNaturalLanguage(schedule, '24h').includes('09:00 to 17:00'));
    assert.ok(formatScheduleNaturalLanguage(schedule).includes('9:00 AM to 5:00 PM'));
  });

  it('an import with an unusable marker color falls back to a real one', () => {
    const result = validateImportPayload({
      schemaVersion: 3, exportedAt: Date.now(), settings: {},
      collections: { c1: { id: 'c1', name: 'News', color: 'url(javascript:x)', targets: [], boundary: {} } },
    } as any);
    assert.equal(result.valid, true);
    assert.ok(/^#[0-9a-f]{6}$/i.test((result.sanitized as any).collections.c1.color));
  });
});
