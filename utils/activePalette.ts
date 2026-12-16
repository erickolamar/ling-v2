import { Appearance, Platform } from 'react-native';
import { readPref } from '@/utils/syncPrefs';
import { appPalettes, defaultPalette, type AppPalette, type AppPaletteName, type ThemeChoice } from '@/constants/palettes';

function systemPalette(): AppPaletteName {
  try {
    if (Platform.OS === 'web') return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'premium' : 'clarte';
    return Appearance.getColorScheme() === 'dark' ? 'premium' : 'clarte';
  } catch { return 'clarte'; }
}

function readStoredChoice(): ThemeChoice {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('palette');
      if (fromUrl && (fromUrl === 'auto' || fromUrl in appPalettes)) return fromUrl as ThemeChoice;
    }
    const stored = readPref('@ling_palette_v2');
    if (stored && (stored === 'auto' || stored in appPalettes)) return stored as ThemeChoice;
  } catch { /* ignore */ }
  return defaultPalette;
}

function readStoredPalette(): AppPaletteName {
  const choice = readStoredChoice();
  return choice === 'auto' ? systemPalette() : choice;
}

/**
 * Palette read once at module load. Changing the theme reloads the web app so
 * every stylesheet is rebuilt with the selected tokens.
 */
export const activePaletteName: AppPaletteName = readStoredPalette();
export const activePalette: AppPalette = appPalettes[activePaletteName];

/** Choix enregistré (peut être « auto »). */
export const activeThemeChoice: ThemeChoice = readStoredChoice();

// Thème automatique : si le téléphone change de mode, la page web se recharge avec la bonne palette.
if (activeThemeChoice === 'auto' && Platform.OS === 'web' && typeof window !== 'undefined') {
  try { window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => window.location.reload()); } catch { /* ignore */ }
}
