import { Stack, useLocalSearchParams } from 'expo-router';
import { LingDashboardView } from '@/app/LingDashboardScreen';
import { addDays, todayKey } from '@/utils/date';
import type { Execution, Task } from '@/utils/types';
import type { LingPage } from '@/utils/lingActions';

/** Aperçu du tableau de bord commun avec des données d'exemple (sans connexion). */
export default function LingDashboardDemo() {
  const { page } = useLocalSearchParams<{ page?: LingPage }>();
  const today = todayKey();
  const start = addDays(today, -11);
  const task = {
    id: 'demo', ownerId: 'demo', title: 'Prospection', description: '', startDate: start, endDate: addDays(start, 29), targetValue: 60,
    reminders: [], subGoals: [], reporting: { frequency: 'Chaque semaine', notes: '' }, trackingType: 'counting_list', status: 'active',
    valueConfig: {}, createdAt: start, executionTime: '08:00',
    scheduleRules: [
      { id: 'x1', kind: 'exclusion', startDate: addDays(today, 1), endDate: addDays(today, 60), weekdays: [0], label: 'Pas de prospection le dimanche', createdAt: today },
      { id: 'e1', kind: 'exception', startDate: addDays(today, 7), endDate: addDays(today, 10), value: 4, label: 'Vacances', createdAt: today },
    ],
    scheduleRulesLog: [{ at: new Date().toISOString(), action: 'create', ruleId: 'e1', summary: 'Exception : 4 par jour' }],
  } as unknown as Task;
  const perDay = [3, 5, 4, 6, 2, 0, 4, 5, 6, 3, 4, 3];
  const rows = perDay.flatMap((n, i) => Array.from({ length: n }, (_, k) => ({
    id: `e${i}_${k}`, taskId: 'demo', ownerId: 'demo', date: addDays(start, i), createdAt: `${addDays(start, i)}T${String(9 + k).padStart(2, '0')}:15:00.000Z`,
    value: 1, status: 'done', trackingType: 'counting_list', reportStatus: i < 8 ? 'sent' : 'awaiting', note: k === 0 ? 'Mme Ngono · Boutique Akwa' : '',
  }))) as unknown as Execution[];
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LingDashboardView task={task} rows={rows} initialPage={page ?? 'dashboard'} onBack={() => undefined} />
    </>
  );
}
