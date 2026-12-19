import { lingAccent } from '@/utils/lingAccent';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WeekMarks } from '@/components/day/WeekMarks';
import { Press } from '@/components/kit/Press';
import { cardLook } from '@/components/kit/elevation';
import { activePalette as p } from '@/utils/activePalette';
import { isRuleFrequency, ruleLabel, ruleSpec } from '@/utils/frequencyRules';
import type { DayMark } from '@/utils/simpleWeek';
import type { Task } from '@/utils/types';

const DAYS: Record<string, string> = { lun: 'Lun', mar: 'Mar', mer: 'Mer', jeu: 'Jeu', ven: 'Ven', sam: 'Sam', dim: 'Dim' };

export function simpleFrequency(task: Pick<Task, 'reporting' | 'executionTime'>): string {
  const f = (task.reporting?.frequency ?? 'daily').trim().toLowerCase();
  const base = f === 'daily' || f.startsWith('duration:') ? 'Tous les jours'
    : f === 'weekdays' ? 'Lun–Ven'
    : f.startsWith('weekdays:') ? f.slice(9).split(',').map((d) => DAYS[d.trim()] ?? d).join(', ')
    : f === 'weekly' ? 'Chaque semaine' : f === 'monthly' ? 'Chaque mois' : f === 'yearly' ? 'Chaque année' : f === 'once' ? 'Une fois'
    : isRuleFrequency(f) ? ruleLabel(ruleSpec(f)) : 'Personnalisé';
  const time = task.executionTime && task.executionTime !== '08:00' ? ` · ${task.executionTime.replace(':', 'h')}` : '';
  return base + time;
}

/** Mes Ling au niveau « Simple » : le nom, le rythme et la semaine en ✓ ✗. */
export function SimpleLing({ task, marks, dates, onDay, onPress, onLongPress, onNamePress }: { task: Task; marks: DayMark[]; dates?: string[]; onDay?: (date: string) => void; onPress: () => void; onLongPress?: () => void; onNamePress?: () => void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={task.title} onPress={onPress} onLongPress={onLongPress} style={[styles.card, cardLook(1), lingAccent(task) ? { borderLeftColor: lingAccent(task), borderLeftWidth: 5 } : null]}>
      <View>
        {onNamePress ? <Pressable accessibilityRole="link" accessibilityLabel={'Fiche de ' + task.title} onPress={onNamePress}><Text numberOfLines={2} style={styles.name}>{task.title}</Text></Pressable> : <Text numberOfLines={2} style={styles.name}>{task.title}</Text>}
        <Text style={styles.sub}>{simpleFrequency(task)}</Text>
      </View>
      <WeekMarks marks={marks} dates={dates} onDay={onDay} />
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderRadius: 18, borderWidth: 1, borderColor: p.border, padding: 14, gap: 10, ...cardLook(1) },
  name: { color: p.text, fontSize: 16, fontWeight: '800' },
  sub: { color: p.textSecondary, fontSize: 12.5 },
});
