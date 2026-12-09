// Colour schemes. Plus Ultra is dark only; each scheme sets the background family and the accent.
// Only the base values below are chosen by hand (they are the approved table): every other colour is
// derived in /src/lib/theme so each scheme meets WCAG AA (src/theme/contrast.test.ts checks every pair).
// Brand purple is not a UI colour: it lives in `brand` (tokens.ts) for the logo, icon and badge enamel.

import type { ColorScheme } from '../lib/domain';
import { AA_TEXT, accentGraphic, accentInk, ensureContrast, mix, onAccent } from '../lib/theme';

export interface SchemeBase {
  bg: string;
  surface: string; // cards
  raised: string; // inputs, keypad keys, value boxes
  current: string; // current set row
  line: string; // hairlines
  outline: string; // secondary button borders
  ink: string; // text
  muted: string; // secondary text
  figureBody: string;
  accent: string;
  /** Fill of the main buttons (Start workout, Complete set, Done…) when it differs from the accent. */
  primary?: string;
  /**
   * Second colour for completion and progress (ticks, rest bar, progress dashes, the current set, Finish and
   * Skip) when it differs from the accent. Labels, the active tab, the figure and records keep the accent.
   */
  second?: string;
}

/**
 * The muscle figure's own colours, the same in every scheme: the owner's muscle atlas (Figma, see
 * design/muscle-atlas). Tones run from the silhouette (0) to the lightest muscle (5); `line` separates them.
 */
export const FIGURE = {
  tones: ['#38424A', '#46535D', '#4B5862', '#4E5B65', '#53616B', '#586670'],
  line: '#303A42',
} as const;

const NEUTRAL: Omit<SchemeBase, 'accent'> = {
  bg: '#0E0E10',
  surface: '#17171A',
  raised: '#222226',
  current: '#1D1D21',
  line: '#2E2E33',
  outline: '#3A3A40',
  ink: '#F4F1EA',
  muted: '#A09C94',
  figureBody: FIGURE.tones[0],
};

export interface SchemeDef {
  name: string;
  base: SchemeBase;
}

export const SCHEMES: Record<ColorScheme, SchemeDef> = {
  neon: { name: 'Neon', base: { ...NEUTRAL, accent: '#39FF14' } },
  // Cyan accent with purple main buttons, on the same black backgrounds as the other schemes. The purple is
  // the brand purple (#8E48C0, tokens.ts brand.purple), used here as a UI colour by the owner's choice.
  ultraviolet: { name: 'Ultraviolet', base: { ...NEUTRAL, accent: '#2EE6FF', primary: '#8E48C0' } },
  volt: { name: 'Volt', base: { ...NEUTRAL, accent: '#E4FF1A' } },
  mono: {
    name: 'Mono',
    base: {
      bg: '#0B0B0C',
      surface: '#161617',
      raised: '#222224',
      current: '#1C1C1E',
      line: '#2C2C2E',
      outline: '#3A3A3D',
      ink: '#FFFFFF',
      muted: '#9A9A9E',
      figureBody: FIGURE.tones[0],
      accent: '#FFFFFF',
    },
  },
  coral: { name: 'Coral', base: { ...NEUTRAL, accent: '#FF6B5A' } },
  // The owner's personal scheme: explosion orange accent, green main buttons. Colours only (no artwork or
  // characters); rename it before any app-store release.
  bakudeku: { name: 'BakuDeku', base: { ...NEUTRAL, accent: '#FF8A1F', primary: '#1FAF72', second: '#1FAF72' } },
};

/** Schemes offered in Settings → Appearance. */
export const SELECTABLE_SCHEMES: ColorScheme[] = ['neon', 'ultraviolet', 'volt', 'mono', 'coral', 'bakudeku'];

/** Builds the full token object from a scheme's base values. */
export function buildColors(b: SchemeBase) {
  const surfaces = [b.bg, b.surface, b.raised, b.current];
  // Outlines, rings, icons, progress, the muscle highlight: 3:1 on every surface (and the figure body).
  const accent = accentGraphic(b.accent, [b.bg, b.surface, b.raised, b.figureBody]);
  const on = onAccent(accent);
  // Main buttons: the accent, or the scheme's own button colour (kept at 3:1 on the backgrounds).
  const primary = b.primary ? accentGraphic(b.primary, [b.bg, b.surface]) : accent;
  // Completion and progress: the accent, or the scheme's second colour (graphic 3:1, ink 4.5:1).
  const second = b.second ? accentGraphic(b.second, [b.bg, b.surface, b.raised]) : accent;

  return {
    bg: b.bg,
    surface: b.surface,
    raised: b.raised,
    current: b.current,
    line: b.line,
    outline: b.outline,
    ink: b.ink,
    muted: b.muted,
    // Set list values: between text and secondary.
    listText: ensureContrast(mix(b.ink, b.muted, 0.5), surfaces, AA_TEXT),
    // "×" separator: secondary mixed toward the background, lightened back to 4.5:1.
    times: accentInk(mix(b.muted, b.bg, 0.35), surfaces),
    accent,
    // Small accent text ("UP NEXT", "SET 2 OF 3", NOW): lightened until 4.5:1 on every surface.
    accentText: accentInk(b.accent, surfaces),
    // Text and icons on accent fills (primary buttons, the PLUS ULTRA banner, ticks).
    onAccent: on,
    primary,
    onPrimary: b.primary ? onAccent(primary) : on,
    second,
    secondText: b.second ? accentInk(b.second, surfaces) : accentInk(b.accent, surfaces),
    tick: second,
    onTick: b.second ? onAccent(second) : on,
    danger: '#FF7A6B',
    onDanger: '#0E0E10',
    scrim: 'rgba(0,0,0,0.6)',
    focus: accent,
    cardBorder: b.line,
    tileBg: b.current,
    figureBody: b.figureBody,
    // The highlight: the accent, softened slightly toward the figure so it sits in the drawing.
    figurePrimary: accentGraphic(mix(accent, FIGURE.tones[5], 0.15), [b.figureBody]),
    figureSecondary: mix(mix(accent, FIGURE.tones[5], 0.15), b.figureBody, 0.45),
  };
}
