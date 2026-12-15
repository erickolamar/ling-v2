import { activePalette } from '@/utils/activePalette';

/**
 * Pont historique : les anciens écrans importent `colors` d'ici.
 * Les valeurs viennent désormais de la palette active (Or & Nuit par défaut),
 * pour que tous les écrans partagent la même identité visuelle.
 */
export const colors = {
  background: activePalette.background,
  surface: activePalette.surface,
  text: activePalette.text,
  subtleText: activePalette.textSecondary,
  primary: activePalette.primary,
  border: activePalette.border,
  muted: activePalette.surfaceSecondary,
};

export const spacing = { xs: 6, sm: 10, md: 16, lg: 20, xl: 24, xxl: 32 };
export const radii = { md: 14, lg: 20, xl: 28 };
export const shadow = {
  card: {
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
};
