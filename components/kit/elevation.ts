import type { ViewStyle } from 'react-native';
import { Platform } from 'react-native';
import { activePalette } from '@/utils/activePalette';
import { effectsReduced } from '@/utils/effects';
import { activeUiStyle } from '@/utils/uiStyle';

export type Elevation = 0 | 1 | 2 | 3;

/**
 * Ombres propres à chaque thème : Clarté = ombres bleu encre très douces ;
 * Nuit & Or = pas d'ombre portée, un filet de lumière en haut de la carte.
 */
export function elevation(level: Elevation): ViewStyle {
  if (level === 0 || effectsReduced() || activeUiStyle === 'plat') return {};
  const light = activePalette.scheme === 'light';
  if (!light) {
    return Platform.select<ViewStyle>({
      web: { boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06)${level > 1 ? ', 0 12px 28px rgba(0,0,0,0.35)' : ''}` } as ViewStyle,
      default: { shadowColor: '#000', shadowOffset: { width: 0, height: level * 3 }, shadowOpacity: 0.28, shadowRadius: level * 8, elevation: level * 2 },
    }) ?? {};
  }
  // Ombre fine (proche) + ombre douce (large) : la carte se détache sans flotter.
  const relief = activeUiStyle === 'relief';
  const glass = activeUiStyle === 'transparent';
  const near = [0, 1, 2, 3][level] * (relief ? 2 : 1);
  const far = [0, 12, 20, 30][level] * (relief ? 1.5 : glass ? 0.8 : 1);
  const dy = [0, 5, 9, 14][level] * (relief ? 1.4 : 1);
  const gain = relief ? 1.5 : glass ? 0.7 : 1;
  const inset = relief ? 'inset 0 1px 0 rgba(255,255,255,0.9), ' : '';
  return Platform.select<ViewStyle>({
    web: { boxShadow: `${inset}0 ${near}px ${near + 1}px rgba(60,40,0,${0.06 * gain}), 0 ${dy}px ${Math.round(far)}px -${Math.round(far / 3)}px rgba(60,40,0,${(level === 1 ? 0.14 : 0.18) * gain})` } as ViewStyle,
    default: { shadowColor: '#3C2800', shadowOffset: { width: 0, height: dy / 2 }, shadowOpacity: (level === 1 ? 0.1 : 0.14) * gain, shadowRadius: far / 3, elevation: level * 2 },
  }) ?? {};
}

/** Rayons de la refonte. */
export const shape = { card: 22, control: 16, pill: 999, icon: 14, sheet: 28 } as const;

/** Fond propre au style : dégradé léger (Relief) ou verre dépoli (Transparent). Sans effet pour Plat/Discret. */
export function cardSkin(): ViewStyle {
  if (effectsReduced()) return {};
  const light = activePalette.scheme === 'light';
  if (activeUiStyle === 'transparent') {
    return Platform.select<ViewStyle>({
      web: { backgroundColor: light ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.07)', backdropFilter: 'blur(12px)' } as ViewStyle,
      default: { backgroundColor: light ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.08)' },
    }) ?? {};
  }
  if (activeUiStyle === 'relief' && Platform.OS === 'web') {
    return { backgroundImage: light ? 'linear-gradient(180deg,#FFFFFF,#FFFAF0)' : 'linear-gradient(180deg,#1B2A4A,#122038)' } as ViewStyle;
  }
  return {};
}

/** Ombre + fond du style choisi, pour les cartes. */
export function cardLook(level: Elevation): ViewStyle {
  return { ...elevation(level), ...cardSkin() };
}
