import { Platform } from 'react-native';
import { readPref, writePref } from '@/utils/syncPrefs';

/**
 * Disposition des quatre onglets : « Widgets » (nouveau, par défaut) montre d'abord
 * des cartes de synthèse ; « Classique » garde l'affichage précédent, inchangé.
 */
export type HomeLayoutName = 'widgets' | 'classique';
export const homeLayoutOrder: HomeLayoutName[] = ['widgets', 'classique'];
export const defaultHomeLayout: HomeLayoutName = 'widgets';
export const homeLayoutLabels: Record<HomeLayoutName, { label: string; description: string }> = {
  widgets: { label: 'Widgets', description: 'Cartes de synthèse en haut (par défaut)' },
  classique: { label: 'Classique', description: 'Affichage précédent, sans cartes de synthèse' },
};

const KEY = 'ling.homeLayout.v1';

function read(): HomeLayoutName {
  try {
    const fromUrl = Platform.OS === 'web' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('layout') : null;
    const value = fromUrl ?? readPref(KEY);
    if (value && (homeLayoutOrder as string[]).includes(value)) return value as HomeLayoutName;
  } catch { /* ignore */ }
  return defaultHomeLayout;
}

/** Lu une fois au chargement, comme la palette et le style des cartes. */
export const activeHomeLayout: HomeLayoutName = read();
export const showsWidgets = activeHomeLayout === 'widgets';

export function setHomeLayout(next: HomeLayoutName) {
  writePref(KEY, next);
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
}
