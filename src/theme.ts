import type { TextStyle } from 'react-native';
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

/** Midnight Ink (Dark) — deep obsidian-navy ground, layered cards, warm gold signal. */
export const DARK_PALETTE: Palette = {
  mode: 'dark',
  bg: '#0B1118',
  surface: '#121B26',
  surfaceHi: '#1A2636',
  surfaceElevated: '#162130',
  border: '#1F2F42',
  borderHi: '#2E435C',
  glassBorder: 'rgba(255,255,255,0.07)',
  text: '#F3EFE6',
  heading: '#FFFFFF',
  muted: '#94A8B8',
  faint: '#6C8091',
  accent: '#F3B94B',
  accentInk: '#131D27',
  accentDim: '#6E5626',
  good: '#5FD18C',
  hard: '#F3B94B',
  again: '#F27D74',
  easy: '#6EC2F0',
  danger: '#F27D74',
  dangerInk: '#2A1210',
  star: '#F7C948',
  shadow: 'rgba(0,0,0,0.45)',
};

/** Warm Paper (Light) — tactile parchment canvas, crisp ivory cards, deep editorial ink. */
export const LIGHT_PALETTE: Palette = {
  mode: 'light',
  bg: '#F6F2EA',
  surface: '#FFFFFF',
  surfaceHi: '#EFE9DD',
  surfaceElevated: '#FFFDF8',
  border: '#E2DACB',
  borderHi: '#CFC5B2',
  glassBorder: 'rgba(24,34,47,0.06)',
  text: '#1F2A37',
  heading: '#101826',
  muted: '#5D6B7A',
  faint: '#8895A4',
  accent: '#C97B12',
  accentInk: '#FFFFFF',
  accentDim: '#F5DFB8',
  good: '#1F8A52',
  hard: '#C97B12',
  again: '#D64545',
  easy: '#1D74B8',
  danger: '#D64545',
  dangerInk: '#FFFFFF',
  star: '#D99100',
  shadow: 'rgba(24,34,47,0.08)',
};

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
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1.6,
      fontWeight: '700',
      color: p.accent,
      textTransform: 'uppercase',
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
      fontSize: 11.5,
      lineHeight: 16,
      letterSpacing: 0.15,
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
  GS1: '#F3B94B',
  GS2: '#68B6F0',
  GS3: '#5FD18C',
  GS4: '#C79BF2',
  Essay: '#F2937E',
};

export const SUBJECT_COLOR_LIGHT: Record<SubjectId, string> = {
  GS1: '#C97B12',
  GS2: '#1D74B8',
  GS3: '#1F8A52',
  GS4: '#7E42B8',
  Essay: '#C8553D',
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
