import { useMemo } from 'react';
import type { ColorScale } from '@/constants/theme';
import { useTheme } from '@/providers/ThemeProvider';

/** Cache styles per appearance without freezing colors at module load. */
export function useThemedStyles<T>(createStyles: (colors: ColorScale) => T): T {
  const { colors } = useTheme();
  return useMemo(() => createStyles(colors), [colors, createStyles]);
}
