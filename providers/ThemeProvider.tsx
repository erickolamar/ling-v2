import { createContext, useContext, useCallback, useEffect, useMemo, useState, useRef, type PropsWithChildren } from 'react';
import { Appearance, ColorSchemeName, Platform, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Colors, ColorScale, ThemeName } from '@/constants/theme';
import { appPalettes, type AppPalette, type AppPaletteName, type ThemeChoice } from '@/constants/palettes';
import { activePaletteName, activeThemeChoice } from '@/utils/activePalette';
import { writePref } from '@/utils/syncPrefs';

const THEME_STORAGE_KEY = '@ling_theme';
const PALETTE_STORAGE_KEY = '@ling_palette_v2';

type ThemeContextValue = {
  theme: ThemeName;
  systemScheme: ColorSchemeName | null;
  effectiveScheme: 'light' | 'dark';
  setTheme: (next: ThemeName) => void;
  palette: AppPalette;
  paletteName: AppPaletteName;
  /** Choix de l'utilisateur : une palette ou « auto » (suit le mode du téléphone). */
  themeChoice: ThemeChoice;
  setPalette: (next: ThemeChoice) => void;
  colors: ColorScale;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [theme, setThemeState] = useState<ThemeName>('dark');
  const [paletteName, setPaletteName] = useState<AppPaletteName>(activePaletteName);
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(activeThemeChoice);
  const fromSystem = useCallback((): AppPaletteName => (Appearance.getColorScheme() === 'dark' ? 'premium' : 'clarte'), []);
  const resolved: 'light' | 'dark' = appPalettes[paletteName].scheme;
  const [loaded, setLoaded] = useState(false);

  const loadTheme = useCallback(async () => {
    try {
      const [stored, storedPalette] = await Promise.all([
        AsyncStorage.getItem(THEME_STORAGE_KEY),
        AsyncStorage.getItem(PALETTE_STORAGE_KEY),
      ]);
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        setThemeState(stored);
      }
      if (storedPalette === 'auto') {
        setThemeChoice('auto');
        setPaletteName(Platform.OS === 'web' ? activePaletteName : fromSystem());
      } else if (storedPalette && storedPalette in appPalettes) {
        setThemeChoice(storedPalette as AppPaletteName);
        setPaletteName(storedPalette as AppPaletteName);
      }
    } catch {
      // Ignore storage errors, fall back to 'system'
    } finally {
      setLoaded(true);
    }
  }, [fromSystem]);

  useEffect(() => {
    loadTheme();
  }, [loadTheme]);

  const pendingWrite = useRef(Promise.resolve());
  useEffect(() => {
    if (loaded && Platform.OS !== 'web' && typeof Appearance.setColorScheme === 'function') {
      // Automatique : on laisse le téléphone décider ; sinon on impose le mode de la palette.
      Appearance.setColorScheme(themeChoice === 'auto' ? null : resolved);
    }
  }, [resolved, loaded, themeChoice]);

  useEffect(() => {
    if (loaded && Platform.OS !== 'web') {
      void SystemUI.setBackgroundColorAsync(appPalettes[paletteName].background).catch(() => {});
    }
  }, [paletteName, loaded]);

  const setTheme = useCallback(async (next: ThemeName) => {
    setThemeState(next);
    pendingWrite.current = pendingWrite.current
      .then(() => AsyncStorage.setItem(THEME_STORAGE_KEY, next))
      .catch(() => {});
    await pendingWrite.current;
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const background = appPalettes[paletteName].background;
    document.documentElement.style.backgroundColor = background;
    document.body.style.backgroundColor = background;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', background);
  }, [paletteName]);

  const setPalette = useCallback(async (next: ThemeChoice) => {
    setThemeChoice(next);
    setPaletteName(next === 'auto' ? fromSystem() : next);
    pendingWrite.current = pendingWrite.current
      .then(() => AsyncStorage.setItem(PALETTE_STORAGE_KEY, next))
      .catch(() => {});
    await pendingWrite.current;
    writePref(PALETTE_STORAGE_KEY, next);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        window.location.reload();
      } catch {
        // ignore
      }
    }
  }, [fromSystem]);

  const palette = appPalettes[paletteName];
  const colors = useMemo(() => palette, [palette]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      systemScheme,
      effectiveScheme: resolved,
      setTheme,
      palette,
      paletteName,
      themeChoice,
      setPalette,
      colors,
    }),
    [theme, systemScheme, resolved, setTheme, palette, paletteName, themeChoice, setPalette, colors]
  );

  if (!loaded) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider.');
  }
  return context;
}
