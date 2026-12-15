import { activePalette as p } from '@/utils/activePalette';

/** Couleurs de « Ma journée » : dérivées du thème actif (Clarté ou Nuit & Or). */
export const dayColors = {
  background: p.background,
  backgroundSoft: p.surfaceSecondary,
  card: p.surface,
  cardRaised: p.surfaceElevated,
  border: p.border,
  borderSoft: p.borderLight,
  gold: p.primary,
  goldDeep: p.gold,
  goldSoft: p.primaryContainer,
  green: p.success,
  greenSoft: p.successContainer,
  blue: p.info,
  blueSoft: p.infoContainer,
  red: p.danger,
  redSoft: p.dangerContainer,
  text: p.text,
  textSoft: p.textSecondary,
  textSecondary: p.textSecondary,
  textMuted: p.textMuted,
  surface: p.surface,
  surfaceSecondary: p.surfaceSecondary,
  borderLight: p.borderLight,
} as const;

export const dayRadii = { hero: 26, card: 22, pill: 999 } as const;
export const daySpacing = { page: 16, card: 14, gap: 12 } as const;
