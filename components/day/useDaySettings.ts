import { useEffect, useState } from 'react';

import { subscribeDayScoreSettings } from '@/services/dailyReportService';
import { defaultDayScoreSettings, type DayScoreSettings } from '@/utils/dayScore';

/** Réglages de « Ma journée » (dont le seuil de jour validé), tenus à jour. */
export function useDaySettings(): DayScoreSettings {
  const [settings, setSettings] = useState<DayScoreSettings>(defaultDayScoreSettings);
  useEffect(() => subscribeDayScoreSettings(setSettings), []);
  return settings;
}
