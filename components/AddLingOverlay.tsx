import { usePathname, useGlobalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { activePalette as p } from '@/utils/activePalette';

/** Fenêtres d'exécution où le petit « + Ling » est proposé. */
const EXECUTION_PATHS = ['/CounterExecutionScreen', '/ValeurSimpleScreen', '/ChronometerScreen', '/IntervalExecutionScreen', '/PointageScreen', '/CountingListScreen', '/ChronocomptaScreenV2'];

/** Petit bouton « ⋯ » d'options dans toute exécution : « Combiner avec d'autres Ling » y est proposé, au choix. */
export function AddLingOverlay() {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ taskId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const taskId = typeof params.taskId === 'string' ? params.taskId : '';
  if (!taskId || !EXECUTION_PATHS.includes(pathname)) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Options de cette Ling"
        onPress={() => setOpen(true)}
        style={[s.fab, { bottom: Math.max(insets.bottom, 8) + 84 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={20} color={p.textMuted} />
      </Pressable>
      <OptionsSheet visible={open} onClose={() => setOpen(false)} title="Options">
        <OptionLink icon="grid-outline" label="Tableau de bord" onPress={() => { setOpen(false); router.push({ pathname: '/LingDashboardScreen', params: { taskId, page: 'dashboard' } } as never); }} />
        <OptionLink icon="link-outline" label="Combiner avec d’autres Ling" onPress={() => { setOpen(false); router.push({ pathname: '/CombinedExecutionScreen', params: { ids: taskId, add: '1' } } as never); }} />
      </OptionsSheet>
    </>
  );
}

const s = StyleSheet.create({
  fab: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 22, borderWidth: 1, height: 44, justifyContent: 'center', position: 'absolute', right: 14, width: 44, zIndex: 20 },
});
