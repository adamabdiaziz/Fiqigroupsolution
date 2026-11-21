/**
 * Fiqi Group — design tokens (2026 refresh).
 *
 * Saturated and confident: a vivid emerald brand colour, saffron gold for
 * the one thing that matters on a screen, coral for urgency, and a colour
 * per campaign category so the app reads at a glance. Text colours keep
 * WCAG AA contrast on their surfaces; the bright tones are used for fills,
 * gradients and accents, not for small text.
 */
import { Platform } from 'react-native';

const light = {
  bg: '#F3F6F4',
  surface: '#FFFFFF',
  surface2: '#F7FAF8',
  surface3: '#EBF1EE',
  line: '#E1E9E4',
  line2: '#CFDCD5',
  ink: '#0B1F17',
  ink2: '#2B4037',
  muted: '#5E7268',
  pri: '#06733F',       // text-safe emerald (AA on white, bg and priSoft)
  pri2: '#066B43',
  priBright: '#12B76A', // fills, glows, charts
  priDeep: '#052E21',
  priSoft: '#D7F5E6',
  priTint: '#ECFBF3',
  gold: '#8A5A0B',
  goldBright: '#F5A524',
  goldSoft: '#FFF0D2',
  bad: '#B42318',
  badBright: '#F04438',
  badSoft: '#FDE7E7',
  warn: '#9A5B00',
  warnSoft: '#FFF2D9',
  ok: '#078A4F',
  onPri: '#FFFFFF',
  scrim: 'rgba(4,18,12,0.5)',
  shadow: '#062016',
};

const dark: typeof light = {
  bg: '#060F0B',
  surface: '#0E1B16',
  surface2: '#12221B',
  surface3: '#182B23',
  line: '#1F342B',
  line2: '#2A4438',
  ink: '#ECF6F1',
  ink2: '#C2D5CB',
  muted: '#8BA397',
  pri: '#3DDC97',
  pri2: '#6EE7B7',
  priBright: '#22C55E',
  priDeep: '#03140E',
  priSoft: '#0F3A2A',
  priTint: '#0B2219',
  gold: '#FBBF24',
  goldBright: '#FBBF24',
  goldSoft: '#3A2C0C',
  bad: '#FF7A7F',
  badBright: '#F04438',
  badSoft: '#3A1517',
  warn: '#FCD34D',
  warnSoft: '#33270B',
  ok: '#4ADE80',
  onPri: '#04140D',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
};

export const Colors = { light, dark };
export type Palette = typeof light;

/** Brand gradients — used for hero surfaces, primary buttons and tiles. */
export const Gradients = {
  emerald: ['#0FA968', '#066B43', '#043D27'] as const,
  forest: ['#052E21', '#0B4A33'] as const,
  saffron: ['#FFB547', '#F08A00'] as const,
  coral: ['#FF6B5B', '#D92D3A'] as const,
  violet: ['#8B5CF6', '#5B21B6'] as const,
  sky: ['#38BDF8', '#0369A1'] as const,
  night: ['#03140E', '#0B2A1E', '#0E3B2A'] as const,
};

/** One colour per campaign / help category — fills and accents (white icons sit on them). */
export const CategoryColor: Record<string, { c: string; g: readonly [string, string] }> = {
  Biyo: { c: '#0284C7', g: ['#38BDF8', '#0369A1'] },
  Caafimaad: { c: '#E11D48', g: ['#FB7185', '#BE123C'] },
  Cunto: { c: '#D97706', g: ['#FBBF24', '#B45309'] },
  Hoy: { c: '#4F46E5', g: ['#818CF8', '#3730A3'] },
  Waxbarasho: { c: '#7C3AED', g: ['#A78BFA', '#5B21B6'] },
  Aas: { c: '#475569', g: ['#94A3B8', '#334155'] },
  'Mag / Diya': { c: '#0D9488', g: ['#2DD4BF', '#0F766E'] },
  Khilaaf: { c: '#EA580C', g: ['#FB923C', '#C2410C'] },
  Nabad: { c: '#0D9488', g: ['#2DD4BF', '#0F766E'] },
  Kale: { c: '#06733F', g: ['#34D399', '#047857'] },
};
export const catColor = (cat?: string | null) => CategoryColor[cat || ''] || CategoryColor.Kale;

export const Fonts = {
  serif: 'Spectral_600SemiBold',
  serifMed: 'Spectral_500Medium',
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) as string,
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace' }) as string,
};

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, huge: 40 } as const;
export const Radius = { sm: 12, md: 16, lg: 22, xl: 30, pill: 999 } as const;
export const MaxWidth = 720;
export const Motion = { fast: 160, base: 260, slow: 900 } as const;
