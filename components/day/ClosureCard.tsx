import { Ionicons } from '@expo/vector-icons';
import { AliveCheck } from '@/components/kit/Alive';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OptionsSheet } from '@/components/kit/OptionsSheet';

import { cardLook } from '@/components/kit/elevation';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { computeClosure, hourLabel, setClosureLimitHour, useClosureLimitHour, useClosureReports } from '@/utils/closure';

const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Petite modale : un seul réglage, l'heure limite de clôture. */
export function ClosureLimitSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const limit = useClosureLimitHour();
  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Heure limite de clôture">
      <Text style={styles.legend}>Une journée clôturée après cette heure est comptée « en retard ».</Text>
      <View style={styles.stepper}>
        <Press accessibilityRole="button" accessibilityLabel="Heure limite plus tôt" onPress={() => setClosureLimitHour(limit - 1)} style={styles.stepBtn}><Ionicons name="remove" size={22} color={p.text} /></Press>
        <Text style={styles.stepVal}>{limit} h 00</Text>
        <Press accessibilityRole="button" accessibilityLabel="Heure limite plus tard" onPress={() => setClosureLimitHour(limit + 1)} style={styles.stepBtn}><Ionicons name="add" size={22} color={p.text} /></Press>
      </View>
    </OptionsSheet>
  );
}

/** Niveau Complet : carte courte (7 derniers jours) ; le détail « Ma clôture » s'ouvre en modale du bas. */
export function ClosureCard() {
  const limit = useClosureLimitHour();
  const reports = useClosureReports(30);
  const [detail, setDetail] = useState(false);
  const [month, setMonth] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const stats = useMemo(() => computeClosure(reports, new Date(), limit, 30), [reports, limit]);
  const week = stats.days.slice(-7);
  const weekCounted = week.filter((d) => d.mark === 'ontime' || d.mark === 'late' || d.mark === 'missed').length;
  const weekOnTime = week.filter((d) => d.mark === 'ontime').length;
  const dots = (
    <View style={styles.row}>
      {week.map((d) => (
        <View key={d.date} style={styles.cell}>
          <Text style={styles.letter}>{LETTERS[new Date(`${d.date}T12:00:00`).getDay()]}</Text>
          <View style={[styles.dot, d.mark === 'ontime' && styles.on, d.mark === 'late' && styles.late, d.mark === 'missed' && styles.miss]}>
            {d.mark === 'ontime' || d.mark === 'late' ? <AliveCheck size={15} color="#fff" /> : d.mark === 'missed' ? <Ionicons name="close" size={15} color={p.danger} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
  const big = weekCounted ? `${weekOnTime} / ${weekCounted} à temps` : 'Pas encore de clôture';
  return (
    <View style={[styles.card, cardLook(1)]} accessibilityLabel="Performance de clôture">
      <Text style={styles.eyebrow}>CLÔTURE · 7 DERNIERS JOURS</Text>
      {dots}
      <Press accessibilityRole="button" onPress={() => { setMonth(false); setDetail(true); }} style={styles.toggle}>
        <Text style={styles.toggleT}>Voir le détail</Text>
      </Press>
      <OptionsSheet visible={detail} onClose={() => setDetail(false)} title="Ma clôture">
        {month ? (
          <>
            <View style={styles.kpi}>
              <Kpi value={`${stats.onTime} / ${stats.counted}`} label="à temps" />
              <Kpi value={String(stats.late)} label="en retard" />
              <Kpi value={String(stats.missed)} label="non clôturées" />
            </View>
            <Text style={styles.legend}>30 derniers jours · meilleure série : {stats.streak} j de suite.</Text>
          </>
        ) : (
          <>
            <Text style={styles.big}>{big}</Text>
            {dots}
            <View style={styles.kpi}>
              <Kpi value={stats.percent == null ? '—' : `${stats.percent} %`} label="à temps" />
              <Kpi value={`${stats.streak} j`} label="série" />
              <Kpi value={stats.avgMinutes == null ? '—' : hourLabel(stats.avgMinutes)} label="heure moyenne" />
            </View>
            <Text style={styles.legend}>✓ à temps · orange : en retard · ✗ non clôturée</Text>
          </>
        )}
        <Press accessibilityRole="button" onPress={() => setLimitOpen(true)} style={styles.link}>
          <View style={{ flex: 1 }}><Text style={styles.linkT}>Heure limite</Text><Text style={styles.legend}>Clôturée avant {limit} h 00 le jour même</Text></View>
          <Text style={styles.toggleT}>Régler ›</Text>
        </Press>
        <Press accessibilityRole="button" onPress={() => setMonth((v) => !v)} style={styles.link}>
          <Text style={styles.linkT}>{month ? 'Voir la semaine' : 'Voir le mois'}</Text>
          <Text style={styles.toggleT}>›</Text>
        </Press>
      </OptionsSheet>
      <ClosureLimitSheet visible={limitOpen} onClose={() => setLimitOpen(false)} />
    </View>
  );
}

function Kpi({ value, label }: { value: string; label: string }) {
  return <View style={styles.k}><Text style={styles.kv}>{value}</Text><Text style={styles.kl}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, marginBottom: 12, ...cardLook(1) },
  eyebrow: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  big: { color: p.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, alignItems: 'center', gap: 4 },
  letter: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: p.success, borderColor: p.success },
  late: { backgroundColor: '#F4B76B', borderColor: '#F4B76B' },
  miss: { backgroundColor: p.dangerContainer, borderColor: p.dangerContainer },
  legend: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  kpi: { flexDirection: 'row', gap: 8 },
  k: { flex: 1, backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingVertical: 9, alignItems: 'center', gap: 1 },
  kv: { color: p.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  kl: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
  linkT: { color: p.text, fontSize: 14, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, paddingVertical: 8 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: p.surfaceSecondary, alignItems: 'center', justifyContent: 'center' },
  stepVal: { color: p.text, fontSize: 26, fontWeight: '800', minWidth: 110, textAlign: 'center' },
  toggle: { alignSelf: 'flex-start', paddingVertical: 2 },
  toggleT: { color: p.primary, fontSize: 13, fontWeight: '800' },
});
