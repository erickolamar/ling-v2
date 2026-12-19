import { StyleSheet, Text, View } from 'react-native';

import { WeekMarks } from '@/components/day/WeekMarks';
import { Press } from '@/components/kit/Press';
import { useComfort } from '@/utils/comfort';
import { Ring } from '@/components/kit/Ring';
import { cardLook } from '@/components/kit/elevation';
import { activePalette as p } from '@/utils/activePalette';
import type { DayMark } from '@/utils/simpleWeek';

export type SimpleHomeItem = { id: string; title: string; timeLabel: string };

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** Accueil au niveau « Simple » : un cercle « parole tenue », une phrase, la semaine en ✓ ✗ et les prochaines actions. */
export function SimpleHome({ done, total, next, todo, week, weekDates: dates, onDay, weekDone, weekTotal, onOpen, onAll }: {
  done: number; total: number; next?: SimpleHomeItem; todo: SimpleHomeItem[]; week: DayMark[]; weekDates?: string[]; onDay?: (date: string) => void; weekDone: number; weekTotal: number;
  onOpen: (id: string) => void; onAll: () => void;
}) {
  const { showNumbers } = useComfort();
  const percent = total ? (done / total) * 100 : 0;
  const message = !total ? 'Rien de prévu aujourd’hui.' : done >= total ? 'Bravo, vous tenez parole.' : !showNumbers ? 'Il reste des engagements à tenir aujourd’hui.' : `Vous avez tenu ${done} ${plural(done, 'engagement', 'engagements')} sur ${total}.`;
  const sub = !total ? 'Profitez de cette journée libre.' : done >= total ? 'Tout est fait pour aujourd’hui.' : next ? `Prochain : ${next.title} à ${next.timeLabel.toLowerCase()}` : (showNumbers ? `Plus que ${total - done} pour finir la journée.` : 'Courage, la journée n’est pas finie.');
  return (
    <>
      <View style={[styles.card, cardLook(1), { alignItems: 'center' }]}>
        <Text style={styles.eyebrow}>AUJOURD’HUI</Text>
        <View style={styles.ringWrap}>
          <Ring value={percent} size={150} stroke={14} showValue={false} color={p.success} />
          <View style={styles.ringCenter} pointerEvents="none">
            <Text style={styles.ringNum}>{showNumbers ? `${done}/${total}` : done >= total && total ? '✓' : '…'}</Text>
            {showNumbers ? <Text style={styles.ringCap}>tenus</Text> : null}
          </View>
        </View>
        <Text style={styles.say}>{message}</Text>
        <Text style={styles.saySub}>{sub}</Text>
        {next && done < total ? (
          <Press accessibilityRole="button" accessibilityLabel={`Faire maintenant ${next.title}`} onPress={() => onOpen(next.id)} style={styles.cta}>
            <Text style={styles.ctaText}>Faire maintenant</Text>
          </Press>
        ) : null}
      </View>

      <View style={[styles.card, cardLook(1)]}>
        <Text style={styles.eyebrow}>MA SEMAINE</Text>
        <WeekMarks marks={week} dates={dates} onDay={onDay} />
        {weekTotal && showNumbers ? <Text style={styles.weekSub}>{weekDone} {plural(weekDone, 'jour tenu', 'jours tenus')} sur {weekTotal}</Text> : null}
      </View>

      {todo.length ? (
        <>
          <View style={styles.sec}>
            <Text style={styles.secTitle}>À faire</Text>
            <Press accessibilityRole="button" onPress={onAll}><Text style={styles.secLink}>Ma journée ›</Text></Press>
          </View>
          {todo.map((item) => (
            <Press key={item.id} accessibilityRole="button" onPress={() => onOpen(item.id)} style={[styles.row, cardLook(1)]}>
              <View style={styles.circle} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={styles.rowName}>{item.title}</Text>
                <Text style={styles.rowSub}>{item.timeLabel.toLowerCase()}</Text>
              </View>
            </Press>
          ))}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderRadius: 18, borderWidth: 1, borderColor: p.border, padding: 14, gap: 10, ...cardLook(1) },
  eyebrow: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  ringWrap: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center' },
  ringNum: { color: p.text, fontSize: 36, fontWeight: '800' },
  ringCap: { color: p.textSecondary, fontSize: 12, fontWeight: '600' },
  say: { color: p.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  saySub: { color: p.textSecondary, fontSize: 13, textAlign: 'center' },
  cta: { backgroundColor: p.primary, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
  ctaText: { color: p.primaryText, fontSize: 14, fontWeight: '800' },
  weekSub: { color: p.textSecondary, fontSize: 12.5, textAlign: 'center' },
  sec: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secTitle: { color: p.text, fontSize: 14, fontWeight: '800' },
  secLink: { color: p.primary, fontSize: 13, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: p.surface, borderRadius: 18, borderWidth: 1, borderColor: p.border, padding: 14 },
  circle: { width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, borderColor: p.textMuted },
  rowName: { color: p.text, fontSize: 16, fontWeight: '800' },
  rowSub: { color: p.textSecondary, fontSize: 12.5 },
});
