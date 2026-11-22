/**
 * Fiqi Group — design tokens.
 *
 * The app is a public ledger, so it is designed like a well-made document,
 * not a marketing page: warm paper, near-black ink, one deep green for the
 * single action on a screen, and terracotta kept for what is urgent. Colour
 * never decorates; it means something (green: act / money in, terracotta:
 * urgent / needs attention, ochre: zakat and pledges). Hierarchy comes from
 * type, space and hairline rules rather than cards, glows and gradients.
 *
 * Reference points: the restraint of Things and Linear, the photography-led
 * storytelling of charity: water, and the editorial type of a newspaper app.
 * Every text colour keeps WCAG AA contrast on bg and surface.
 */
import { Platform } from 'react-native';

const light = {
  bg: '#F6F3EC',        // paper
  surface: '#FFFDF8',   // a sheet laid on the paper
  surface2: '#F1EDE4',
  surface3: '#E8E3D8',
  line: '#E3DDD1',      // hairlines
  line2: '#D2CBBD',
  ink: '#17201B',
  ink2: '#3A4540',
  muted: '#676C65',
  pri: '#0F4D3A',       // deep green: the one action, money received
  pri2: '#14604A',
  priBright: '#2D7458', // progress fills
  priDeep: '#0B2E23',
  priSoft: '#E1EAE2',
  priTint: '#EDF1EA',
  gold: '#7A5512',      // ochre: zakat, pledges
  goldBright: '#A9792A',
  goldSoft: '#F2E9D4',
  bad: '#A33A22',       // terracotta: urgent
  badBright: '#C0502E',
  badSoft: '#F5E4DB',
  warn: '#875800',
  warnSoft: '#F3EAD3',
  ok: '#2C6A4D',
  onPri: '#FFFDF8',
  scrim: 'rgba(23,32,27,0.45)',
  shadow: '#2A241A',
};

const dark: typeof light = {
  bg: '#121412',
  surface: '#191C19',
  surface2: '#1E221E',
  surface3: '#272B27',
  line: '#2A2E2A',
  line2: '#383D38',
  ink: '#ECE8DF',
  ink2: '#C8C3B8',
  muted: '#9B978D',
  pri: '#93CBAE',
  pri2: '#AAD8BF',
  priBright: '#5FA884',
  priDeep: '#0B1A14',
  priSoft: '#1F2E26',
  priTint: '#18211C',
  gold: '#D8B36C',
  goldBright: '#D8B36C',
  goldSoft: '#2E2717',
  bad: '#E79A7E',
  badBright: '#D5714F',
  badSoft: '#3A231B',
  warn: '#E0B866',
  warnSoft: '#30281A',
  ok: '#93CBAE',
  onPri: '#0E1A14',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
};

export const Colors = { light, dark };
export type Palette = typeof light;

/**
 * Kept for older call sites: every pair is now a single flat tone, so
 * nothing in the app renders as a gradient.
 */
export const Gradients = {
  emerald: ['#0F4D3A', '#0F4D3A'] as const,
  forest: ['#0F4D3A', '#0F4D3A'] as const,
  saffron: ['#7A5512', '#7A5512'] as const,
  coral: ['#A33A22', '#A33A22'] as const,
  violet: ['#3A4540', '#3A4540'] as const,
  sky: ['#3A4540', '#3A4540'] as const,
  night: ['#121412', '#121412'] as const,
};

/** Categories are words, not colours: one ink tone for all of them. */
export const CategoryColor: Record<string, { c: string; g: readonly [string, string] }> = {};
export const catColor = (_cat?: string | null) => ({ c: '#0F4D3A', g: ['#0F4D3A', '#0F4D3A'] as const });

export const Fonts = {
  serif: 'Spectral_600SemiBold',
  serifMed: 'Spectral_500Medium',
  serifBook: 'Spectral_400Regular',
  serifItalic: 'Spectral_400Regular_Italic',
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) as string,
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace' }) as string,
};

/** A 4-pt scale with deliberate jumps: tight inside a block, generous between blocks. */
export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32, huge: 48 } as const;
export const Radius = { sm: 6, md: 10, lg: 12, xl: 14, pill: 999 } as const;
export const MaxWidth = 680;
/** Short, ease-out, never bouncy. */
export const Motion = { fast: 140, base: 220, slow: 420 } as const;
