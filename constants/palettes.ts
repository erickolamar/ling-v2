import type { ColorScale } from '@/constants/theme';

export type AppPaletteName = 'clarte' | 'premium';

export type AppPalette = ColorScale & {
  label: string;
  description: string;
  dot: string;
  gold: string;
  scheme: 'light' | 'dark';
  success: string;
  successContainer: string;
  warning: string;
  warningContainer: string;
  info: string;
  infoContainer: string;
  violet: string;
  onAccent: string;
  scrim: string;
};

const base = {
  tint: '#FFFFFF',
  icon: '#9BA1A6',
  tabIconDefault: '#9BA1A6',
  tabIconSelected: '#FFFFFF',
  primaryText: '#07120B',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export const appPalettes: Record<AppPaletteName, AppPalette> = {
  // B · Clarté — thème par défaut : ivoire, encre bleue, or discret.
  clarte: {
    ...base,
    label: 'Clarté',
    description: 'Jour : ivoire, encre bleue, or discret',
    dot: '#B8860B',
    gold: '#9A6F08',
    scheme: 'light',
    background: '#F9F6EF',
    surface: '#FFFFFF',
    surfaceSecondary: '#EFEAE0',
    surfaceElevated: '#FFFFFF',
    text: '#14213D',
    textSecondary: '#4A5670',
    textMuted: '#6F7A90',
    primary: '#9A6F08',
    primaryContainer: '#F6EACB',
    primaryText: '#FFFFFF',
    border: '#E8E1D2',
    borderLight: '#F0EBDF',
    danger: '#C03447',
    dangerContainer: '#FBE3E6',
    success: '#1B7F5A',
    successContainer: '#DDF3E9',
    warning: '#B45F06',
    warningContainer: '#FCEBD3',
    info: '#2457B8',
    infoContainer: '#E1EAFB',
    violet: '#6D45C9',
    onAccent: '#FFFFFF',
    scrim: 'rgba(20, 33, 61, 0.45)',
    overlay: 'rgba(20, 33, 61, 0.45)',
    tint: '#9A6F08',
    icon: '#6F7A90',
    tabIconDefault: '#6F7A90',
    tabIconSelected: '#9A6F08',
  },
  // A · Nuit & Or — option sombre premium.
  premium: {
    ...base,
    label: 'Nuit & Or',
    description: 'Nuit : bleu profond, or raffiné',
    dot: '#E7B93B',
    gold: '#E7B93B',
    scheme: 'dark',
    background: '#070D1A',
    surface: '#0D1830',
    surfaceSecondary: '#14233F',
    surfaceElevated: '#182A4A',
    text: '#EEF3FB',
    textSecondary: '#B4C2DA',
    textMuted: '#8FA3C4',
    primary: '#E7B93B',
    primaryContainer: '#2A2410',
    primaryText: '#1A1405',
    border: '#1F3253',
    borderLight: '#172745',
    danger: '#FF7A8A',
    dangerContainer: '#33141D',
    success: '#4FD1A1',
    successContainer: '#0F2F2A',
    warning: '#FFA45B',
    warningContainer: '#33220F',
    info: '#7FB2FF',
    infoContainer: '#12264A',
    violet: '#B58CFF',
    onAccent: '#0A1020',
    scrim: 'rgba(3, 8, 16, 0.68)',
    tabIconSelected: '#E7B93B',
  },
};

export const paletteOrder: AppPaletteName[] = ['clarte', 'premium'];

export const defaultPalette: AppPaletteName = 'clarte';

/** Choix de thème proposé à l'utilisateur : « auto » suit le mode clair/sombre du téléphone. */
export type ThemeChoice = AppPaletteName | 'auto';
export const themeChoiceOrder: ThemeChoice[] = ['clarte', 'premium', 'auto'];
