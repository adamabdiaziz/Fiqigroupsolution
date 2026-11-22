/**
 * Fiqi Group — design tokens: bright and tactile.
 *
 * Research behind it (Google's Material 3 Expressive studies, Airbnb's 2025
 * redesign, Duolingo, Monzo): bold colour, bigger key actions and clear
 * shapes are preferred and found faster, as long as familiar patterns and
 * text labels stay. So: a white page, one confident Fiqi green for action,
 * a warm gold accent, a solid colour per category, chunky rounded shapes
 * with a solid "edge" that presses down. Solid colours only — no glows,
 * gradients or frosted glass. Always light.
 *
 * Every text/background pair here meets WCAG AA (checked with a script);
 * white icons on the category colours meet the 3:1 non-text minimum.
 */
import { Platform } from 'react-native';

const light = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#F3F7F4',  // soft green-grey panels
  surface3: '#E6EEE9',
  line: '#E4EBE6',      // card borders
  line2: '#D3DED7',
  ink: '#10231A',
  ink2: '#34463D',
  muted: '#64736B',
  pri: '#07824A',       // Fiqi green: buttons, active states (white text 4.9:1)
  pri2: '#06713F',      // green text on light panels
  priBright: '#13A85F', // progress fills
  priDeep: '#05603A',   // the pressable edge under green buttons
  priSoft: '#DDF5E8',
  priTint: '#EFFAF4',
  gold: '#8A5A00',      // gold text
  goldBright: '#FFB020',// gold fills (dark text on top)
  goldDeep: '#D48A00',
  goldSoft: '#FFF3D6',
  bad: '#D92D3A',
  badBright: '#E0434B',
  badSoft: '#FDE8EA',
  warn: '#8A5A00',
  warnSoft: '#FFF3D6',
  ok: '#06713F',
  onPri: '#FFFFFF',
  scrim: 'rgba(16,35,26,0.45)',
  shadow: '#10231A',
};

export const Colors = { light, dark: light };
export type Palette = typeof light;

/** Kept for older call sites; every pair is one solid tone. */
export const Gradients = {
  emerald: ['#07824A', '#07824A'] as const,
  forest: ['#05603A', '#05603A'] as const,
  saffron: ['#FFB020', '#FFB020'] as const,
  coral: ['#E0434B', '#E0434B'] as const,
  violet: ['#7C5CE6', '#7C5CE6'] as const,
  sky: ['#1A84D4', '#1A84D4'] as const,
  night: ['#05603A', '#05603A'] as const,
};

/** A solid colour per category, with the darker edge used under tiles. White icons sit on them. */
export const CategoryColor: Record<string, { c: string; edge: string; soft: string; g: readonly [string, string] }> = {
  Biyo: { c: '#1A84D4', edge: '#13649F', soft: '#E3F1FC', g: ['#1A84D4', '#1A84D4'] },
  Caafimaad: { c: '#E0434B', edge: '#B32D35', soft: '#FDE8EA', g: ['#E0434B', '#E0434B'] },
  Cunto: { c: '#D9650A', edge: '#A94E07', soft: '#FFEEDD', g: ['#D9650A', '#D9650A'] },
  Abaar: { c: '#D9650A', edge: '#A94E07', soft: '#FFEEDD', g: ['#D9650A', '#D9650A'] },
  Hoy: { c: '#7C5CE6', edge: '#5B3FC0', soft: '#EEE9FD', g: ['#7C5CE6', '#7C5CE6'] },
  Waxbarasho: { c: '#0E9384', edge: '#0A6F63', soft: '#DFF6F3', g: ['#0E9384', '#0E9384'] },
  'Agoon iyo Carmal': { c: '#0E9384', edge: '#0A6F63', soft: '#DFF6F3', g: ['#0E9384', '#0E9384'] },
  Aas: { c: '#5B6B7F', edge: '#435062', soft: '#ECEFF3', g: ['#5B6B7F', '#5B6B7F'] },
  Nabad: { c: '#07824A', edge: '#05603A', soft: '#DDF5E8', g: ['#07824A', '#07824A'] },
  'Mag / Diya': { c: '#07824A', edge: '#05603A', soft: '#DDF5E8', g: ['#07824A', '#07824A'] },
  Khilaaf: { c: '#07824A', edge: '#05603A', soft: '#DDF5E8', g: ['#07824A', '#07824A'] },
  Kale: { c: '#07824A', edge: '#05603A', soft: '#DDF5E8', g: ['#07824A', '#07824A'] },
};
export const catColor = (cat?: string | null) => CategoryColor[cat || ''] || CategoryColor.Kale;

/**
 * Nunito — rounded and friendly — for headings, figures, buttons and labels;
 * the phone's own font for running text. The serif* names are kept so older
 * call sites pick up the new face.
 */
export const Fonts = {
  black: 'Nunito_900Black',
  heavy: 'Nunito_800ExtraBold',
  bold: 'Nunito_700Bold',
  semi: 'Nunito_600SemiBold',
  serif: 'Nunito_800ExtraBold',
  serifMed: 'Nunito_800ExtraBold',
  serifBook: 'Nunito_600SemiBold',
  serifItalic: 'Nunito_600SemiBold_Italic',
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) as string,
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace' }) as string,
};

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, huge: 44 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 } as const;
/** The solid edge under pressable things; pressing closes it. */
export const Edge = 4;
export const MaxWidth = 640;
export const Motion = { fast: 120, base: 220, slow: 500 } as const;
