import { usePathname, useGlobalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { activePalette as p } from '@/utils/activePalette';

/** Fenêtres d'exécution où le petit « + Ling » est proposé. */
const EXECUTION_PATHS = ['/CounterExecutionScreen', '/ValeurSimpleScreen', '/ChronometerScreen', '/IntervalExecutionScreen', '/PointageScreen', '/CountingListScreen', '/ChronocomptaScreenV2'];

/** Petit bouton « + » accessible dans toute exécution : transforme ce Ling en exécution commune. */
export function AddLingOverlay() {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ taskId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const taskId = typeof params.taskId === 'string' ? params.taskId : '';
  if (!taskId || !EXECUTION_PATHS.includes(pathname)) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ajouter un Ling à cette exécution"
      onPress={() => router.push({ pathname: '/CombinedExecutionScreen', params: { ids: taskId, add: '1' } } as never)}
      style={[s.fab, { bottom: Math.max(insets.bottom, 8) + 84 }]}
    >
      <Text style={s.plus}>+</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  fab: { alignItems: 'center', backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 22, borderStyle: 'dashed', borderWidth: 1.5, height: 44, justifyContent: 'center', position: 'absolute', right: 12, width: 44, zIndex: 50 },
  plus: { color: p.primary, fontSize: 24, fontWeight: '800', lineHeight: 26 },
});
