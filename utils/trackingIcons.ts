import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

export type TrackingIconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Icône visuelle associée à chaque type de suivi.
 * Utilisée dans les listes, les rapports et le paramétrage pour remplacer
 * le texte brut par un repère visuel cross-platform (Ionicons).
 */
export function getTrackingIconName(trackingType?: string | null): TrackingIconName {
  switch (trackingType) {
    case 'simple':
      return 'checkmark-circle-outline';
    case 'execution':
      return 'play-circle-outline';
    case 'valeur_simple':
      return 'speedometer-outline';
    case 'counter':
      return 'add-circle-outline';
    case 'chronometer':
      return 'timer-outline';
    case 'chronocompta':
      return 'stopwatch-outline';
    case 'pointage':
      return 'list-outline';
    case 'list_calculated':
      return 'calculator-outline';
    case 'pointage_calculation':
      return 'grid-outline';
    case 'evolution':
      return 'trending-up-outline';
    case 'rechute':
      return 'refresh-circle-outline';
    case 'combination':
      return 'layers-outline';
    default:
      return 'ellipse-outline';
  }
}
