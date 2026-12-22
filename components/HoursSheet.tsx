import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { RangeBubbles, TimeBubbles } from '@/components/kit/BubbleField';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { ToleranceChips } from '@/components/ToleranceChips';
import { updateTaskFields, updateTaskValueConfig } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { entryMemoryKey } from '@/utils/entryMemory';
import { timeToleranceOf } from '@/utils/followLevel';
import { entryTimesOf, hoursPatch } from '@/utils/programmedEntry';
import type { ScheduleWindow, Task } from '@/utils/types';

/** « Horaires et ponctualité » : les heures, les plages et le retard permis, au même endroit. */
export function HoursSheet({ task, visible, onClose, onSaved }: { task: Task; visible: boolean; onClose: () => void; onSaved?: () => void }) {
  const hasHours = task.trackingType === 'execution' || task.trackingType === 'valeur_simple';
  const [times, setTimes] = useState<string[]>([]);
  const [windows, setWindows] = useState<ScheduleWindow[]>([]);
  const [tolerance, setTolerance] = useState(timeToleranceOf(task));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const precise = task.trackingType !== 'execution' || task.valueConfig?.executionPreciseTimeEnabled;
    setTimes(hasHours && precise && task.valueConfig?.executionTimes?.length ? entryTimesOf(task) : []);
    setWindows(task.scheduleWindows ?? []); setTolerance(timeToleranceOf(task));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relu à l'ouverture seulement : une mise à jour en direct n'efface pas la saisie
  }, [visible]);
  const save = async () => {
    setBusy(true);
    try {
      const hours = hasHours ? hoursPatch(task, times) : null;
      if (hours) await updateTaskValueConfig(task.id, task.valueConfig, hours.valueConfig);
      await updateTaskFields(task.id, { scheduleWindows: windows, timeToleranceMin: tolerance, ...(hours?.targetValue != null ? { targetValue: hours.targetValue } : {}) });
      await AsyncStorage.removeItem(entryMemoryKey(task.id)).catch(() => undefined);
      onSaved?.(); onClose();
    } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Horaires et ponctualité">
      <View style={{ gap: 14 }}>
        {hasHours ? <TimeBubbles value={times} onChange={setTimes} /> : null}
        <RangeBubbles value={windows} onChange={setWindows} />
        {times.length || windows.length ? <ToleranceChips value={tolerance} onChange={setTolerance} /> : null}
        <Press accessibilityRole="button" disabled={busy} onPress={save} style={[st.cta, busy && { opacity: 0.5 }]}><Text style={st.ctaT}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text></Press>
      </View>
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, justifyContent: 'center', minHeight: 48 },
  ctaT: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
