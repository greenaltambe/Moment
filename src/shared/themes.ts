/**
 * Moment themes.
 * The colors themselves live in ui/theme.css (six hand-tuned themes, each with a light and a
 * dark version). This file only knows their names, and how to carry over choices made before
 * themes existed.
 */

export const PALETTES = [
  { id: 'meadow', label: 'Meadow' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'ember', label: 'Ember' },
  { id: 'tide', label: 'Tide' },
  { id: 'sand', label: 'Sand' },
  { id: 'blossom', label: 'Blossom' },
] as const;

export type PaletteId = (typeof PALETTES)[number]['id'];

export const DEFAULT_PALETTE_ID: PaletteId = 'meadow';

export type ThemeSetting = 'system' | 'light' | 'dark';

export function isPaletteId(value: unknown): value is PaletteId {
  return PALETTES.some((p) => p.id === value);
}

export function sanitizePaletteId(value: unknown): PaletteId {
  return isPaletteId(value) ? value : DEFAULT_PALETTE_ID;
}

/** The nearest theme for each of the colors that could be picked before themes existed. */
const LEGACY_ACCENT_TO_PALETTE: Record<string, PaletteId> = {
  moment: 'meadow',
  'gnome-green': 'meadow',
  'gnome-blue': 'tide',
  'gnome-teal': 'tide',
  'gnome-slate': 'tide',
  'firefox-blue': 'tide',
  'gnome-yellow': 'sand',
  'gnome-orange': 'ember',
  'gnome-red': 'ember',
  'firefox-orange': 'ember',
  'gnome-pink': 'blossom',
  'firefox-magenta': 'blossom',
  'gnome-purple': 'dusk',
  'firefox-violet': 'dusk',
};

/**
 * Turns settings saved by earlier versions (a theme that could be "sepia", plus one accent
 * color for light and one for dark) into the current theme and palette.
 */
export function readLegacyAppearance(raw: {
  theme?: unknown;
  palette?: unknown;
  accentLight?: unknown;
  accentDark?: unknown;
}): { theme: ThemeSetting; palette: PaletteId } {
  const rawTheme = raw.theme;
  const theme: ThemeSetting =
    rawTheme === 'light' || rawTheme === 'dark' || rawTheme === 'system' ? rawTheme : rawTheme === 'sepia' ? 'light' : 'system';

  if (isPaletteId(raw.palette)) return { theme, palette: raw.palette };
  if (rawTheme === 'sepia') return { theme, palette: 'sand' };

  const accent = theme === 'dark' ? raw.accentDark : raw.accentLight;
  const palette = typeof accent === 'string' ? LEGACY_ACCENT_TO_PALETTE[accent] : undefined;
  return { theme, palette: palette ?? DEFAULT_PALETTE_ID };
}
