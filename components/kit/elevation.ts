import type { ViewStyle } from 'react-native';
import { Platform } from 'react-native';
import { activePalette } from '@/utils/activePalette';

export type Elevation = 0 | 1 | 2 | 3;

/**
 * Ombres propres à chaque thème : Clarté = ombres bleu encre très douces ;
 * Nuit & Or = pas d'ombre portée, un filet de lumière en haut de la carte.
 */
export function elevation(level: Elevation): ViewStyle {
  if (level === 0) return {};
  const light = activePalette.scheme === 'light';
  if (!light) {
    return Platform.select<ViewStyle>({
      web: { boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06)${level > 1 ? ', 0 12px 28px rgba(0,0,0,0.35)' : ''}` } as ViewStyle,
      default: { shadowColor: '#000', shadowOffset: { width: 0, height: level * 3 }, shadowOpacity: 0.28, shadowRadius: level * 8, elevation: level * 2 },
    }) ?? {};
  }
  const radius = [0, 10, 18, 28][level];
  const dy = [0, 3, 8, 14][level];
  return Platform.select<ViewStyle>({
    web: { boxShadow: `0 ${dy}px ${radius}px rgba(20,33,61,${level === 1 ? 0.07 : 0.1})` } as ViewStyle,
    default: { shadowColor: '#14213D', shadowOffset: { width: 0, height: dy }, shadowOpacity: level === 1 ? 0.07 : 0.1, shadowRadius: radius, elevation: level * 2 },
  }) ?? {};
}

/** Rayons de la refonte. */
export const shape = { card: 22, control: 16, pill: 999, icon: 14, sheet: 28 } as const;
