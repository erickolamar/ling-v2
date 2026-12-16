import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Style des cartes : Plat · Discret (défaut) · Relief · Transparent. */
export type UiStyleName = 'plat' | 'discret' | 'relief' | 'transparent';
export const uiStyleOrder: UiStyleName[] = ['plat', 'discret', 'relief', 'transparent'];
export const defaultUiStyle: UiStyleName = 'discret';
export const uiStyleLabels: Record<UiStyleName, { label: string; description: string }> = {
  plat: { label: 'Plat', description: 'Bordure seule, sans ombre' },
  discret: { label: 'Discret', description: 'Ombre fine (par défaut)' },
  relief: { label: 'Relief', description: 'Ombres marquées et reflet' },
  transparent: { label: 'Transparent', description: 'Verre dépoli' },
};

const KEY = 'ling.uiStyle.v1';

function read(): UiStyleName {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return defaultUiStyle;
  try {
    const value = new URLSearchParams(window.location.search).get('uistyle') ?? window.localStorage.getItem(KEY);
    if (value && (uiStyleOrder as string[]).includes(value)) return value as UiStyleName;
  } catch { /* ignore */ }
  return defaultUiStyle;
}

/** Lu une fois au chargement (comme la palette) ; le web se recharge après un changement. */
export const activeUiStyle: UiStyleName = read();

export function setUiStyle(next: UiStyleName) {
  AsyncStorage.setItem(KEY, next).catch(() => {});
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try { window.localStorage.setItem(KEY, next); window.location.reload(); } catch { /* ignore */ }
  }
}
