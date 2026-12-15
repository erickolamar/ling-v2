import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import type { TrackingType } from '@/utils/types';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Une icône distincte par type d'outil (fenêtre Outils). */
export const TOOL_ICONS: Partial<Record<TrackingType, IconName>> = {
  list_calculated: 'calculator-outline',
  counting_list: 'list-outline',
  pointage: 'checkbox-outline',
  pointage_calculation: 'checkmark-done-outline',
  chronometer: 'stopwatch-outline',
  chronocompta: 'timer-outline',
  simple: 'hourglass-outline',
  rechute: 'refresh-outline',
  valeur_simple: 'trending-up-outline',
  counter: 'add-circle-outline',
  execution: 'flash-outline',
  program: 'calendar-outline',
};
export const toolIcon = (type: TrackingType): IconName => TOOL_ICONS[type] ?? 'apps-outline';
