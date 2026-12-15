/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#0a7ea4';
const tintColorDark = '#fff';

export const Colors = {
  light: {
    text: '#11181C',
    background: '#fff',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
    surface: '#FFFFFF',
    surfaceSecondary: '#F2F4F7',
    surfaceElevated: '#FFFFFF',
    textSecondary: '#4A5568',
    textMuted: '#718096',
    primary: '#0B7A4B',
    primaryContainer: '#D1FAE5',
    primaryText: '#FFFFFF',
    border: '#E2E8F0',
    borderLight: '#EDF2F7',
    danger: '#C53030',
    dangerContainer: '#FED7D7',
    overlay: 'rgba(0, 0, 0, 0.4)',
  },
  dark: {
    text: '#ECEDEE',
    background: '#151718',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
    surface: '#151A22',
    surfaceSecondary: '#1C222A',
    surfaceElevated: '#1F2630',
    textSecondary: '#A8B3C4',
    textMuted: '#7C8798',
    primary: '#20C06F',
    primaryContainer: '#133326',
    primaryText: '#07120B',
    border: '#2A313C',
    borderLight: '#232A34',
    danger: '#FF6B6B',
    dangerContainer: '#3A1D1D',
    overlay: 'rgba(0, 0, 0, 0.6)',
  },
};


export type ThemeName = 'light' | 'dark' | 'system';
export type ColorScale = typeof Colors.light;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
