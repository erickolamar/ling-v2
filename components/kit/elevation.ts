import type { ViewStyle } from 'react-native';
import { Platform } from 'react-native';
import { activePalette } from '@/utils/activePalette';
import { effectsReduced } from '@/utils/effects';

export type Elevation = 0 | 1 | 2 | 3;

/**
 * Ombres propres à chaque thème : Clarté = ombres bleu encre très douces ;
 * Nuit & Or = pas d'ombre portée, un filet de lumière en haut de la carte.
 */
export function elevation(level: Elevation): ViewStyle {
  if (level === 0 || effectsReduced()) return {};
  const light = activePalette.scheme === 'light';
  if (!light) {
    return Platform.select<ViewStyle>({
      web: { boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06)${level > 1 ? ', 0 12px 28px rgba(0,0,0,0.35)' : ''}` } as ViewStyle,
      default: { shadowColor: '#000', shadowOffset: { width: 0, height: level * 3 }, shadowOpacity: 0.28, shadowRadius: level * 8, elevation: level * 2 },
    }) ?? {};
  }
  // Ombre fine (proche) + ombre douce (large) : la carte se détache sans flotter.
  const near = [0, 1, 2, 3][level];
  const far = [0, 12, 20, 30][level];
  const dy = [0, 5, 9, 14][level];
  return Platform.select<ViewStyle>({
    web: { boxShadow: `0 ${near}px ${near + 1}px rgba(60,40,0,0.06), 0 ${dy}px ${far}px -${Math.round(far / 3)}px rgba(60,40,0,${level === 1 ? 0.14 : 0.18})` } as ViewStyle,
    default: { shadowColor: '#3C2800', shadowOffset: { width: 0, height: dy / 2 }, shadowOpacity: level === 1 ? 0.1 : 0.14, shadowRadius: far / 3, elevation: level * 2 },
  }) ?? {};
}

/** Rayons de la refonte. */
export const shape = { card: 22, control: 16, pill: 999, icon: 14, sheet: 28 } as const;
