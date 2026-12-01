/**
 * Moment colors.
 * Pure helpers (no DOM): the preset list (Moment, GNOME, Firefox), validation,
 * and a palette generator. One chosen color produces every surface, border, text
 * and button color, so nothing on screen comes from a different color family.
 */

export type AccentGroup = 'moment' | 'gnome' | 'firefox';

export interface AccentDef {
  readonly id: string;
  readonly label: string;
  readonly group: AccentGroup;
  readonly hex: string;
}

/**
 * GNOME values are the libadwaita accent palette. Firefox values are the
 * Firefox / Proton brand accents (blue, violet, magenta, orange).
 */
export const ACCENTS = [
  { id: 'moment', label: 'Moment Green', group: 'moment', hex: '#15803d' },

  { id: 'gnome-blue', label: 'Blue', group: 'gnome', hex: '#3584e4' },
  { id: 'gnome-teal', label: 'Teal', group: 'gnome', hex: '#2190a4' },
  { id: 'gnome-green', label: 'Green', group: 'gnome', hex: '#3a944a' },
  { id: 'gnome-yellow', label: 'Yellow', group: 'gnome', hex: '#c88800' },
  { id: 'gnome-orange', label: 'Orange', group: 'gnome', hex: '#ed5b00' },
  { id: 'gnome-red', label: 'Red', group: 'gnome', hex: '#e62d42' },
  { id: 'gnome-pink', label: 'Pink', group: 'gnome', hex: '#d56199' },
  { id: 'gnome-purple', label: 'Purple', group: 'gnome', hex: '#9141ac' },
  { id: 'gnome-slate', label: 'Slate', group: 'gnome', hex: '#6f8396' },

  { id: 'firefox-blue', label: 'Firefox Blue', group: 'firefox', hex: '#0061e0' },
  { id: 'firefox-violet', label: 'Firefox Violet', group: 'firefox', hex: '#592acb' },
  { id: 'firefox-magenta', label: 'Firefox Magenta', group: 'firefox', hex: '#e31587' },
  { id: 'firefox-orange', label: 'Firefox Orange', group: 'firefox', hex: '#e25f00' },
] as const satisfies readonly AccentDef[];

export type AccentId = (typeof ACCENTS)[number]['id'];

export const DEFAULT_ACCENT_ID: AccentId = 'moment';

export const VALID_ACCENT_IDS: readonly string[] = ACCENTS.map((a) => a.id);

export function isValidAccentId(value: unknown): value is AccentId {
  return typeof value === 'string' && VALID_ACCENT_IDS.includes(value);
}

export function sanitizeAccentId(value: unknown): AccentId {
  return isValidAccentId(value) ? value : DEFAULT_ACCENT_ID;
}

export function getAccentHex(id: unknown): string {
  const found = ACCENTS.find((a) => a.id === id);
  return (found ?? ACCENTS[0]).hex;
}

export type AccentScheme = 'light' | 'dark' | 'sepia';

/** CSS custom properties that make up a complete theme. */
export const PALETTE_PROPS = [
  '--bg-main',
  '--bg-sidebar',
  '--card-bg',
  '--elevated-bg',
  '--border',
  '--input-bg',
  '--input-border',
  '--text-main',
  '--text-muted',
  '--accent',
  '--accent-hover',
  '--accent-light',
  '--on-accent',
  '--danger',
  '--danger-hover',
  '--danger-light',
  '--on-danger',
  '--warning',
  '--warning-light',
] as const;

export type PaletteProp = (typeof PALETTE_PROPS)[number];
export type Palette = Readonly<Record<PaletteProp, string>>;

/** The warm brown that Calm Sepia is built from. */
export const SEPIA_SEED = '#8a5a24';

type RGB = readonly [number, number, number];
/** Lightness 0-1, chroma 0-~0.37, hue in degrees (OKLCH: equal steps look equal). */
type LCH = readonly [number, number, number];

function parseHex(hex: string): RGB {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex(c: RGB): string {
  return '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

function toLinear(v: number): number {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function fromLinear(v: number): number {
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
}

function hexToLch(hex: string): LCH {
  const [r, g, b] = parseHex(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
}

/** Converts to hex, trading away chroma until the color fits on an sRGB screen. */
function lch(L: number, C: number, H: number): string {
  const lightness = Math.max(0, Math.min(1, L));
  const a = Math.cos((H * Math.PI) / 180);
  const b = Math.sin((H * Math.PI) / 180);
  for (let chroma = C; ; chroma -= 0.004) {
    const c = Math.max(0, chroma);
    const l = Math.pow(lightness + c * (0.3963377774 * a + 0.2158037573 * b), 3);
    const m = Math.pow(lightness - c * (0.1055613458 * a + 0.0638541728 * b), 3);
    const s = Math.pow(lightness - c * (0.0894841775 * a + 1.291485548 * b), 3);
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (c === 0 || rgb.every((v) => v >= -0.0001 && v <= 1.0001)) {
      const [r, g, bl] = rgb.map((v) => fromLinear(Math.max(0, Math.min(1, v))));
      return toHex([r, g, bl]);
    }
  }
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_CONTRAST = 4.5;
const CONTROL_CONTRAST = 3;

/** Moves lightness in `step` increments until the color stands out enough from every background. */
function readableOn(
  [L, C, H]: LCH,
  backgrounds: readonly string[],
  step: number,
  minimum = TEXT_CONTRAST
): { hex: string; lightness: number } {
  let lightness = L;
  let hex = lch(lightness, C, H);
  while (lightness > 0 && lightness < 1 && backgrounds.some((bg) => contrastRatio(hex, bg) < minimum)) {
    lightness += step;
    hex = lch(lightness, C, H);
  }
  return { hex, lightness };
}

/** Lightness and chroma for each surface and text role. */
const RECIPES = {
  light: {
    bg: [0.975, 0.007],
    sidebar: [0.952, 0.013],
    card: [0.994, 0.003],
    elevated: [0.94, 0.016],
    border: [0.89, 0.018],
    inputBorder: [0.66, 0.025],
    text: [0.25, 0.028],
    muted: [0.5, 0.025],
  },
  dark: {
    bg: [0.165, 0.012],
    sidebar: [0.19, 0.015],
    card: [0.215, 0.016],
    elevated: [0.265, 0.019],
    border: [0.325, 0.022],
    inputBorder: [0.52, 0.028],
    text: [0.945, 0.008],
    muted: [0.74, 0.02],
  },
  sepia: {
    bg: [0.935, 0.036],
    sidebar: [0.912, 0.046],
    card: [0.968, 0.025],
    elevated: [0.9, 0.048],
    border: [0.845, 0.055],
    inputBorder: [0.62, 0.06],
    text: [0.31, 0.04],
    muted: [0.46, 0.045],
  },
} as const;

/**
 * Builds a complete theme from one color. Surfaces and text are faintly tinted with its hue,
 * and anything that carries text or marks a control is adjusted until it is readable.
 */
export function computePalette(seedHex: string, scheme: AccentScheme): Palette {
  const [seedL, seedC, seedHue] = hexToLch(seedHex);
  const recipe = RECIPES[scheme];
  const dark = scheme === 'dark';
  // Sepia paper stays yellowish; its brown accent keeps its own hue
  const hue = scheme === 'sepia' ? 85 : seedHue;
  // A grayish seed (Slate) gives grayish surfaces
  const strength = scheme === 'sepia' ? 1 : Math.min(1, seedC / 0.11);
  const tone = ([L, C]: readonly [number, number]) => lch(L, C * strength, hue);
  // Text and controls move away from the surfaces: darker on light, lighter on dark
  const step = dark ? 0.01 : -0.01;

  const bg = tone(recipe.bg);
  const sidebar = tone(recipe.sidebar);
  const card = tone(recipe.card);
  const elevated = tone(recipe.elevated);
  const surfaces = [bg, sidebar, card, elevated];

  const accentLight = lch(dark ? 0.31 : recipe.elevated[0] - 0.01, seedC * (dark ? 0.38 : 0.3), seedHue);
  const text = readableOn([recipe.text[0], recipe.text[1] * strength, hue], [...surfaces, accentLight], step);
  const muted = readableOn([recipe.muted[0], recipe.muted[1] * strength, hue], surfaces, step);
  const inputBorder = readableOn(
    [recipe.inputBorder[0], recipe.inputBorder[1] * strength, hue],
    [bg, card],
    step,
    CONTROL_CONTRAST
  );

  const accent = readableOn(
    [dark ? Math.max(seedL, 0.72) : seedL, seedC, seedHue],
    // White button text sits on the accent in the light themes
    dark ? [...surfaces, accentLight] : [...surfaces, accentLight, '#ffffff'],
    step
  );
  const darkInk = lch(0.17, 0.03 * strength, seedHue);
  const onAccent = dark && contrastRatio(accent.hex, darkInk) >= TEXT_CONTRAST ? darkInk : '#ffffff';
  const accentHover = lch(accent.lightness + (dark ? 0.05 : -0.06), seedC, seedHue);

  // Danger and warning keep their own hues: their meaning must not change with the accent
  const dangerLight = dark ? lch(0.29, 0.055, 25) : lch(recipe.elevated[0], 0.035, 25);
  const danger = readableOn([dark ? 0.73 : 0.53, 0.18, 27], [...surfaces, dangerLight], step);
  const warningLight = dark ? lch(0.3, 0.05, 80) : lch(recipe.elevated[0] + 0.01, 0.05, 85);
  const warning = readableOn([dark ? 0.8 : 0.5, 0.12, 70], [...surfaces, warningLight], step);

  return {
    '--bg-main': bg,
    '--bg-sidebar': sidebar,
    '--card-bg': card,
    '--elevated-bg': elevated,
    '--border': tone(recipe.border),
    '--input-bg': card,
    '--input-border': inputBorder.hex,
    '--text-main': text.hex,
    '--text-muted': muted.hex,
    '--accent': accent.hex,
    '--accent-hover': accentHover,
    '--accent-light': accentLight,
    '--on-accent': onAccent,
    '--danger': danger.hex,
    '--danger-hover': lch(danger.lightness + (dark ? 0.05 : -0.06), 0.18, 27),
    '--danger-light': dangerLight,
    '--on-danger': dark ? lch(0.17, 0.03, 27) : '#ffffff',
    '--warning': warning.hex,
    '--warning-light': warningLight,
  };
}
