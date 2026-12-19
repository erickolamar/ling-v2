import { useDaySettings } from '@/components/day/useDaySettings';
import { globalThreshold } from '@/utils/dayValidation';
import { useComfort } from '@/utils/comfort';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { WeekMarks } from '@/components/day/WeekMarks';
import { cardLook } from '@/components/kit/elevation';
import { useAuth } from '@/providers/AuthProvider';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { todayKey } from '@/utils/date';
import { weekDates, weekMarks } from '@/utils/simpleWeek';
import { DayBreakdownSheet } from '@/components/day/DayBreakdownSheet';
import type { Execution, Task } from '@/utils/types';

/** Bilan en une phrase : « Vous avez tenu 5 jours sur 7 », puis la semaine en ✓ ✗. */
export function SimpleBilan() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  useEffect(() => {
    if (!user) return undefined;
    const a = subscribeTasks(setTasks, () => undefined);
    const b = subscribeAllExecutions(setExecutions, () => undefined);
    return () => { a(); b(); };
  }, [user]);
  const { showNumbers } = useComfort();
  const daySettings = useDaySettings();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const marks = useMemo(() => weekMarks(tasks, executions, todayKey(), new Date(), todayKey(), globalThreshold(daySettings)), [tasks, executions, daySettings]);
  const done = marks.filter((m) => m === 'y').length;
  const total = marks.filter((m) => m === 'y' || m === 'o' || m === 'n').length;
  const text = !total ? 'Pas encore de bilan cette semaine.' : (showNumbers ? `Vous avez tenu ${done} ${done > 1 ? 'jours' : 'jour'} sur ${total}.` : done === total ? 'Vous avez tenu parole toute la semaine.' : 'Voici votre semaine.');
  const sub = !total ? 'Dès le premier jour terminé, il apparaît ici.' : done === total ? 'Belle semaine : vous tenez parole.' : done * 2 >= total ? 'Bonne semaine. Continuez ainsi.' : 'Une semaine plus difficile : la suivante est une nouvelle chance.';
  return (
    <View style={[styles.card, cardLook(1)]}>
      <Text style={styles.eyebrow}>CETTE SEMAINE</Text>
      <Text style={styles.big}>{text}</Text>
      <Text style={styles.sub}>{sub}</Text>
      <WeekMarks marks={marks} dates={weekDates(todayKey())} onDay={setOpenDay} />
      <DayBreakdownSheet date={openDay} tasks={tasks} executions={executions} onClose={() => setOpenDay(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderRadius: 18, borderWidth: 1, borderColor: p.border, padding: 14, gap: 8, marginBottom: 12, ...cardLook(1) },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  big: { color: p.text, fontSize: 17, fontWeight: '800' },
  sub: { color: p.textSecondary, fontSize: 12.5 },
});
