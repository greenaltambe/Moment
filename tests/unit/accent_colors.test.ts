import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ACCENTS,
  PALETTE_PROPS,
  SEPIA_SEED,
  computePalette,
  getAccentHex,
  contrastRatio,
  isValidAccentId,
  sanitizeAccentId,
} from '../../dist/chrome/shared/accent.js';
import { applyTheme, setAccentPreferences } from '../../dist/chrome/ui/theme.js';
import { migrateStorageState } from '../../dist/chrome/storage/migrations.js';

function mockEl() {
  const props = new Map<string, string>();
  return {
    props,
    setAttribute() {},
    style: {
      setProperty: (k: string, v: string) => props.set(k, v),
      removeProperty: (k: string) => props.delete(k),
    },
  } as any;
}

describe('Accent colors', () => {
  it('offers Moment, 9 GNOME and Firefox presets', () => {
    assert.equal(ACCENTS.filter((a) => a.group === 'gnome').length, 9);
    assert.ok(ACCENTS.filter((a) => a.group === 'firefox').length >= 4);
    assert.ok(isValidAccentId('gnome-teal'));
    assert.equal(sanitizeAccentId('nope'), 'moment');
  });

  it('keeps every text and control pairing readable for every color', () => {
    const surfaces = ['--bg-main', '--bg-sidebar', '--card-bg', '--elevated-bg'] as const;
    const cases = [
      ...ACCENTS.flatMap((a) => (['light', 'dark'] as const).map((scheme) => ({ id: a.id, hex: a.hex as string, scheme }))),
      { id: 'sepia', hex: SEPIA_SEED, scheme: 'sepia' as const },
    ];
    for (const { id, hex, scheme } of cases) {
      const p = computePalette(hex, scheme);
      const check = (fg: keyof typeof p, bg: keyof typeof p, minimum = 4.5) => {
        const ratio = contrastRatio(p[fg], p[bg]);
        assert.ok(ratio >= minimum, `${id} ${scheme}: ${fg} on ${bg} is ${ratio.toFixed(2)}`);
      };
      for (const bg of surfaces) {
        check('--text-main', bg);
        check('--text-muted', bg);
        check('--accent', bg);
        check('--danger', bg);
        check('--warning', bg);
      }
      check('--text-main', '--accent-light');
      check('--accent', '--accent-light');
      check('--on-accent', '--accent');
      check('--on-accent', '--accent-hover');
      check('--on-danger', '--danger');
      check('--on-danger', '--danger-hover');
      check('--danger', '--danger-light');
      check('--warning', '--warning-light');
      check('--input-border', '--card-bg', 3);
      check('--input-border', '--bg-main', 3);
    }
  });

  it('tints the backgrounds with the chosen color, not only the buttons', () => {
    const blue = computePalette(getAccentHex('gnome-blue'), 'light');
    const pink = computePalette(getAccentHex('gnome-pink'), 'light');
    for (const prop of ['--bg-main', '--bg-sidebar', '--card-bg', '--elevated-bg', '--border', '--text-main'] as const) {
      assert.ok(blue[prop] !== pink[prop], prop);
    }
  });

  it('theme.css holds the generated default and sepia palettes', () => {
    const css = fs.readFileSync('src/ui/theme.css', 'utf8');
    const blockAfter = (selector: string) => {
      const start = css.indexOf('{', css.indexOf(selector));
      return css.slice(start, css.indexOf('}', start));
    };
    const expected = [
      [':root[data-effective-theme="light"]', computePalette(getAccentHex('moment'), 'light')],
      [':root[data-effective-theme="dark"]', computePalette(getAccentHex('moment'), 'dark')],
      [':not([data-effective-theme="sepia"])', computePalette(getAccentHex('moment'), 'dark')],
      [':root[data-effective-theme="sepia"]', computePalette(SEPIA_SEED, 'sepia')],
    ] as const;
    for (const [selector, palette] of expected) {
      const block = blockAfter(selector);
      const values: Record<string, string> = palette;
      for (const prop of PALETTE_PROPS) {
        assert.ok(block.includes(`${prop}: ${values[prop]};`), `${selector} ${prop} should be ${values[prop]}`);
      }
    }
  });

  it('applies the accent for the effective appearance only', () => {
    const el = mockEl();
    setAccentPreferences('gnome-blue', 'gnome-pink');
    applyTheme('light', el);
    const lightAccent = el.props.get('--accent');
    assert.ok(lightAccent);
    applyTheme('dark', el);
    assert.ok(el.props.get('--accent') !== lightAccent);
    applyTheme('sepia', el);
    assert.equal(el.props.size, 0);
    setAccentPreferences('moment', 'moment');
    applyTheme('light', el);
    assert.equal(el.props.size, 0);
  });

  it('migration keeps valid accents and defaults invalid ones', () => {
    const s: any = migrateStorageState({ settings: { accentLight: 'firefox-blue', accentDark: 'bogus' } } as any);
    assert.equal(s.settings.accentLight, 'firefox-blue');
    assert.equal(s.settings.accentDark, 'moment');
  });
});
