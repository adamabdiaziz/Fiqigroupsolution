/**
 * Fiqi Group — design tokens for the app.
 *
 * The same palette as the website: a deep acacia green, warm gold for
 * the one thing that matters on a screen, quiet surfaces, ink text.
 * Dark mode is its own set of steps, not an inversion.
 */
import { Platform } from 'react-native';

const light = {
  bg: '#F3F7F5',
  surface: '#FFFFFF',
  surface2: '#F7FBF9',
  surface3: '#EEF5F1',
  line: '#E2EBE6',
  line2: '#D2DED7',
  ink: '#14261F',
  ink2: '#33463F',
  muted: '#64756C',
  pri: '#2F5A4B',
  pri2: '#264A3E',
  priDeep: '#1C3A30',
  priSoft: '#E3ECE7',
  priTint: '#F3F7F5',
  gold: '#C2902F',
  goldSoft: '#F6EBD3',
  bad: '#8F2F22',
  badSoft: '#F8EBE9',
  warn: '#7A5208',
  warnSoft: '#FBF1DC',
  ok: '#24895F',
  onPri: '#FFFFFF',
  scrim: 'rgba(10,22,18,0.45)',
  shadow: '#0E2219',
};

const dark: typeof light = {
  bg: '#0B1612',
  surface: '#12211B',
  surface2: '#162720',
  surface3: '#1B2E26',
  line: '#22362D',
  line2: '#2C4338',
  ink: '#EAF2EE',
  ink2: '#C3D2CA',
  muted: '#8FA39A',
  pri: '#7FB59F',
  pri2: '#9CCAB6',
  priDeep: '#0E1C17',
  priSoft: '#1E3A30',
  priTint: '#14261F',
  gold: '#E2B865',
  goldSoft: '#3A2F17',
  bad: '#F0A196',
  badSoft: '#3A1E1A',
  warn: '#E9C27A',
  warnSoft: '#372B12',
  ok: '#6FCF9F',
  onPri: '#0B1612',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
};

export const Colors = { light, dark };
export type Palette = typeof light;

export const Fonts = {
  serif: 'Spectral_600SemiBold',
  serifMed: 'Spectral_500Medium',
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) as string,
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace' }) as string,
};

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, huge: 40 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const MaxWidth = 720;

export const Motion = { fast: 160, base: 260, slow: 900 } as const;
