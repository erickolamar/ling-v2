import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { cardLook } from '@/components/kit/elevation';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { computeClosure, hourLabel, useClosureLimitHour, useClosureReports } from '@/utils/closure';

const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Niveau Complet : performance de clôture des journées (à temps, en retard, non clôturées, série, heure moyenne). */
export function ClosureCard() {
  const limit = useClosureLimitHour();
  const reports = useClosureReports(30);
  const [month, setMonth] = useState(false);
  const stats = useMemo(() => computeClosure(reports, new Date(), limit, 30), [reports, limit]);
  const week = stats.days.slice(-7);
  const weekCounted = week.filter((d) => d.mark === 'ontime' || d.mark === 'late' || d.mark === 'missed').length;
  const weekOnTime = week.filter((d) => d.mark === 'ontime').length;
  return (
    <View style={[styles.card, cardLook(1)]} accessibilityLabel="Performance de clôture">
      <Text style={styles.eyebrow}>{month ? 'CLÔTURE · 30 DERNIERS JOURS' : 'CLÔTURE · 7 DERNIERS JOURS'}</Text>
      {month ? null : (
        <>
          <Text style={styles.big}>{weekCounted ? `${weekOnTime} / ${weekCounted} à temps` : 'Pas encore de clôture'}</Text>
          <View style={styles.row}>
            {week.map((d) => (
              <View key={d.date} style={styles.cell}>
                <Text style={styles.letter}>{LETTERS[new Date(`${d.date}T12:00:00`).getDay()]}</Text>
                <View style={[styles.dot, d.mark === 'ontime' && styles.on, d.mark === 'late' && styles.late, d.mark === 'missed' && styles.miss]}>
                  {d.mark === 'ontime' ? <Ionicons name="checkmark" size={15} color="#fff" /> : d.mark === 'late' ? <Ionicons name="checkmark" size={15} color="#fff" /> : d.mark === 'missed' ? <Ionicons name="close" size={15} color={p.danger} /> : null}
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.legend}>✓ à temps · orange : clôturée en retard · ✗ non clôturée</Text>
        </>
      )}
      <View style={styles.kpi}>
        {month ? (
          <>
            <Kpi value={`${stats.onTime} / ${stats.counted}`} label="à temps" />
            <Kpi value={String(stats.late)} label="en retard" />
            <Kpi value={String(stats.missed)} label="non clôturées" />
          </>
        ) : (
          <>
            <Kpi value={stats.percent == null ? '—' : `${stats.percent} %`} label="à temps" />
            <Kpi value={`${stats.streak} j`} label="série" />
            <Kpi value={stats.avgMinutes == null ? '—' : hourLabel(stats.avgMinutes)} label="heure moyenne" />
          </>
        )}
      </View>
      <Text style={styles.legend}>Une journée est « à temps » si elle est clôturée avant {limit} h 00 le jour même.</Text>
      <Press accessibilityRole="button" onPress={() => setMonth((v) => !v)} style={styles.toggle}>
        <Text style={styles.toggleT}>{month ? 'Voir la semaine' : 'Voir le mois'}</Text>
      </Press>
    </View>
  );
}

function Kpi({ value, label }: { value: string; label: string }) {
  return <View style={styles.k}><Text style={styles.kv}>{value}</Text><Text style={styles.kl}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, marginBottom: 12 },
  eyebrow: { color: p.textMuted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  big: { color: p.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, alignItems: 'center', gap: 4 },
  letter: { color: p.textMuted, fontSize: 11, fontWeight: '700' },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: p.success, borderColor: p.success },
  late: { backgroundColor: '#F4B76B', borderColor: '#F4B76B' },
  miss: { backgroundColor: p.dangerContainer, borderColor: p.dangerContainer },
  legend: { color: p.textMuted, fontSize: 11.5, lineHeight: 16 },
  kpi: { flexDirection: 'row', gap: 8 },
  k: { flex: 1, backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingVertical: 9, alignItems: 'center', gap: 1 },
  kv: { color: p.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  kl: { color: p.textMuted, fontSize: 10.5, fontWeight: '700' },
  toggle: { alignSelf: 'flex-start', paddingVertical: 2 },
  toggleT: { color: p.primary, fontSize: 13, fontWeight: '800' },
});
