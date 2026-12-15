import { appPalettes, defaultPalette, type AppPalette, type AppPaletteName } from '@/constants/palettes';

function readStoredPalette(): AppPaletteName {
  if (typeof window === 'undefined') return defaultPalette;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('palette');
    if (fromUrl && fromUrl in appPalettes) return fromUrl as AppPaletteName;
    const stored = window.localStorage.getItem('@ling_palette_v2');
    if (stored && stored in appPalettes) return stored as AppPaletteName;
  } catch {
    // ignore
  }
  return defaultPalette;
}

/**
 * Palette read once at module load. Changing the theme reloads the web app so
 * every stylesheet is rebuilt with the selected tokens.
 */
export const activePaletteName: AppPaletteName = readStoredPalette();
export const activePalette: AppPalette = appPalettes[activePaletteName];
