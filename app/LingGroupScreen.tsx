import { useLocalSearchParams, useRouter } from 'expo-router';

import { LingGroupPanel } from '@/components/LingGroupPanel';

/** Écran plein « Vue groupe » : le panneau partagé avec le tableau de bord de la Ling. */
export default function LingGroupScreen() {
  const router = useRouter();
  const { taskId, level } = useLocalSearchParams<{ taskId?: string; level?: string }>();
  return <LingGroupPanel taskId={taskId} level={level} onBack={() => router.back()} />;
}
