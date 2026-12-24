import { Platform, type TextStyle } from 'react-native';
import type { SubjectId, ThemeMode } from '@/types';
import { useStore } from '@/data/store';

export interface Palette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceHi: string;
  surfaceElevated: string;
  border: string;
  borderHi: string;
  glassBorder: string;
  text: string;
  heading: string;
  muted: string;
  faint: string;
  accent: string;
  accentInk: string;
  accentDim: string;
  good: string;
  hard: string;
  again: string;
  easy: string;
  danger: string;
  dangerInk: string;
  star: string;
  shadow: string;
}

/** Slate (dark): a school slate, with the green ink that gazetted officers sign in. */
export const DARK_PALETTE: Palette = {
  mode: 'dark',
  bg: '#101514',
  surface: '#18201E',
  surfaceHi: '#222C29',
  surfaceElevated: '#1B2422',
  border: '#28332F',
  borderHi: '#3A4843',
  glassBorder: 'rgba(255,255,255,0.07)',
  text: '#E6ECE8',
  heading: '#FFFFFF',
  muted: '#9DADA6',
  faint: '#7C8D85',
  accent: '#4FC892',
  accentInk: '#06231A',
  accentDim: '#1F4A3A',
  good: '#4FC892',
  hard: '#E9B44C',
  again: '#F0857B',
  easy: '#74B9EA',
  danger: '#F0857B',
  dangerInk: '#2A1210',
  star: '#F0C544',
  shadow: 'rgba(0,0,0,0.45)',
};

/** Answer booklet (light): white sheets on a cool desk, officer's green ink. */
export const LIGHT_PALETTE: Palette = {
  mode: 'light',
  bg: '#EEF2F0',
  surface: '#FFFFFF',
  surfaceHi: '#E4EAE7',
  surfaceElevated: '#FFFFFF',
  border: '#D6DEDA',
  borderHi: '#B9C5BF',
  glassBorder: 'rgba(16,32,26,0.06)',
  text: '#1C2723',
  heading: '#0D1512',
  muted: '#52625B',
  faint: '#6B7B74',
  accent: '#0B6B49',
  accentInk: '#FFFFFF',
  accentDim: '#CFE5DB',
  good: '#0B6B49',
  hard: '#94610A',
  again: '#B93A32',
  easy: '#1F67A3',
  danger: '#B93A32',
  dangerInk: '#FFFFFF',
  star: '#B98200',
  shadow: 'rgba(16,32,26,0.08)',
};

/** Reading face for card text; the interface itself uses the system sans. */
export const READING_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Noto Serif", serif',
});

/** Default export preserved for static imports; prefer `usePalette()` inside components. */
export const C = DARK_PALETTE;

export function usePalette(): Palette {
  const { state } = useStore();
  return state.settings.theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
}

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

export const R = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };

export function makeTypography(p: Palette): Record<
  'eyebrow' | 'display' | 'h1' | 'h2' | 'body' | 'small' | 'micro' | 'num' | 'button',
  TextStyle
> {
  return {
    eyebrow: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '700',
      color: p.accent,
    },
    display: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: '800',
      color: p.heading,
      letterSpacing: -0.6,
    },
    h1: {
      fontSize: 22,
      lineHeight: 28,
      fontWeight: '800',
      color: p.heading,
      letterSpacing: -0.4,
    },
    h2: {
      fontSize: 16,
      lineHeight: 22,
      fontWeight: '700',
      color: p.text,
    },
    body: {
      fontSize: 15.5,
      lineHeight: 24,
      color: p.text,
    },
    small: {
      fontSize: 13.5,
      lineHeight: 20,
      color: p.muted,
    },
    micro: {
      fontSize: 12.5,
      lineHeight: 17,
      color: p.muted,
    },
    num: {
      fontSize: 42,
      lineHeight: 46,
      fontWeight: '800',
      color: p.heading,
      fontVariant: ['tabular-nums'],
      letterSpacing: -1.4,
    },
    button: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      letterSpacing: 0.1,
    },
  };
}

export const T = makeTypography(DARK_PALETTE);

export function useTypography() {
  const p = usePalette();
  return makeTypography(p);
}

export const SUBJECT_COLOR: Record<SubjectId, string> = {
  GS1: '#E9B44C',
  GS2: '#74B9EA',
  GS3: '#A9C85A',
  GS4: '#C3A0EC',
  Essay: '#F09A82',
};

export const SUBJECT_COLOR_LIGHT: Record<SubjectId, string> = {
  GS1: '#94610A',
  GS2: '#1F67A3',
  GS3: '#5A7212',
  GS4: '#7A45AE',
  Essay: '#B24A31',
};

export function subjectColor(subject: SubjectId, mode: ThemeMode = 'dark'): string {
  return mode === 'light' ? SUBJECT_COLOR_LIGHT[subject] : SUBJECT_COLOR[subject];
}

export const SUBJECT_ICON: Record<SubjectId, 'library-outline' | 'business-outline' | 'leaf-outline' | 'compass-outline' | 'create-outline'> = {
  GS1: 'library-outline',
  GS2: 'business-outline',
  GS3: 'leaf-outline',
  GS4: 'compass-outline',
  Essay: 'create-outline',
};

export const SUBJECT_LABEL: Record<SubjectId, string> = {
  GS1: 'Heritage, History & Geography',
  GS2: 'Polity, Governance & IR',
  GS3: 'Economy, Science & Environment',
  GS4: 'Ethics, Integrity & Aptitude',
  Essay: 'Essays, Stories & Themes',
};

export const SUBJECTS: SubjectId[] = ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'];

/** Translucent tint of a hex colour, for chips and rails. */
export function tint(hex: string, alpha = 0.16): string {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}
