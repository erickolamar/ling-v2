import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { OptionGroup, OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { activePalette } from '@/utils/activePalette';
import { cardLook } from '@/components/kit/elevation';
import {
  computeProgramFollow,
  toMinutes,
  type ProgramFollowInput,
  type ProgramMemberRow,
  type ProgramMemberState,
} from '@/utils/groupProgramFollow';

const STATE_LABEL: Record<ProgramMemberState, string> = {
  run: 'En cours',
  late: 'En retard',
  idle: 'Non lancée',
  wait: 'En attente',
  stop: 'Arrêté',
};
const STATE_COLOR: Record<ProgramMemberState, string> = {
  run: '#EDC46B',
  late: '#FFA45B',
  idle: '#FF7A7A',
  wait: '#A3B1C6',
  stop: '#8393AB',
};
const SEVERITY_COLOR = { bad: '#FF7A7A', warn: activePalette.warning, stop: '#8393AB', soon: '#7FB2FF' } as const;
const SORTS = [
  { id: 'name', label: 'Nom' },
  { id: 'progress', label: 'Avancement' },
  { id: 'late', label: 'Retard' },
] as const;
const FILTERS = [
  { id: 'all', label: 'Tous' },
  { id: 'run', label: 'En cours' },
  { id: 'watch', label: 'À suivre' },
] as const;

const hours = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;

export function GroupProgramDashboard({
  title,
  subtitle,
  data,
  onBack,
  onOpenGroup,
  onOpenMember,
  onAction,
}: {
  title: string;
  subtitle: string;
  data: ProgramFollowInput;
  onBack?: () => void;
  onOpenGroup?: () => void;
  onOpenMember?: (memberId: string) => void;
  /** Actions du bandeau « À suivre » (relance, contact…). */
  onAction?: (kind: 'remind' | 'contact' | 'replan', memberId: string) => void;
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [sort, setSort] = useState<(typeof SORTS)[number]['id']>('name');
  const [menu, setMenu] = useState(false);
  const r = useMemo(() => computeProgramFollow(data), [data]);
  const cur = r.currentSession;

  const rows = useMemo(() => {
    const filtered = r.rows.filter((row) => (filter === 'all' ? true : filter === 'run' ? row.state === 'run' || row.state === 'late' : row.state !== 'run' || !!row.flag));
    return [...filtered].sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name, 'fr') : sort === 'progress' ? b.minutesDone - a.minutesDone : b.lateMinutes - a.lateMinutes);
  }, [r.rows, filter, sort]);
  const watchCount = r.rows.filter((row) => row.state !== 'run' || !!row.flag).length;
  const runCount = r.counts.run + r.counts.late;

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.root}>
      <ScreenBar title={title} subtitle={subtitle} onBack={onBack} pill={`${FILTERS.find((f) => f.id === filter)?.label}`} onOptions={() => setMenu(true)} />

      {cur ? (
        <View style={styles.card}>
          <Text style={styles.badge}>EN COURS</Text>
          <Text style={styles.big}>{cur.title} en cours</Text>
          <Text style={styles.muted}>Aujourd’hui · {cur.startTime} – {cur.endTime}</Text>
          <Text style={styles.remaining}>{hours(r.remainingMinutes)} restantes</Text>
          <View style={styles.track}><View style={[styles.fill, { width: `${r.elapsedPct}%` }]} /></View>
          <View style={styles.distribution}>
            {(['run', 'late', 'idle', 'stop'] as ProgramMemberState[]).map((k) => (
              <View key={k} style={styles.distItem}>
                <View style={[styles.dot, { backgroundColor: STATE_COLOR[k] }]} />
                <Text style={styles.distText}>{STATE_LABEL[k]}</Text>
                <Text style={styles.distCount}>{r.counts[k]}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.card}><Text style={styles.big}>Aucune séance aujourd’hui</Text></View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.steps}>
        {data.sessions.map((s, i) => {
          const st = r.sessionStatus[i];
          return (
            <View key={s.id} style={[styles.step, st === 'current' && styles.stepOn]}>
              <Ionicons color={st === 'done' ? '#4FD1A1' : st === 'current' ? p.primary : p.textMuted} name={st === 'done' ? 'checkmark-circle' : st === 'current' ? 'time-outline' : 'calendar-outline'} size={20} />
              <Text style={styles.stepTitle}>{s.title}</Text>
              <Text style={styles.muted}>{s.date.slice(8)}/{s.date.slice(5, 7)} · {s.startTime}–{s.endTime}</Text>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.kpis}>
        <Kpi label="Progression" value={`${r.kpis.progressPct} %`} detail={`${r.kpis.done} / ${r.kpis.total} séances`} />
        <Kpi label="Rythme" value={`${r.kpis.rhythmPct} %`} detail="réalisées sur attendues à date" />
        <Kpi label="Ponctualité" value={`${r.kpis.punctualityPct} %`} detail={`${r.kpis.onTime} dans les délais sur ${r.kpis.launched}`} />
        <Kpi label="Volume horaire" value={`${r.kpis.volumePct} %`} detail={`${r.kpis.doneHours} h sur ${r.kpis.plannedHours} h à date`} />
        <Kpi label="Retard cumulé" value={`${r.kpis.lateTotal} min`} detail={`Moyenne ${r.kpis.lateAverage} min par séance`} />
      </View>

      {r.watch.length ? (
        <View style={styles.card}>
          <Text style={styles.section}>À suivre maintenant</Text>
          {r.watch.map((w, i) => (
            <View key={`${w.memberId}-${i}`} style={styles.watchItem}>
              <View style={[styles.sev, { backgroundColor: SEVERITY_COLOR[w.severity] }]} />
              <View style={styles.flex}>
                <Text style={[styles.tag, { color: SEVERITY_COLOR[w.severity] }]}>{w.tag.toUpperCase()}</Text>
                <Text style={styles.watchTitle}>{w.title}</Text>
                <Text style={styles.muted}>{w.text}</Text>
                <View style={styles.actionsRow}>
                  {w.severity === 'bad' ? <ActionButton primary label="Relancer" onPress={() => onAction?.('remind', w.memberId)} /> : null}
                  {w.severity === 'warn' ? <ActionButton primary label="Contacter" onPress={() => onAction?.('contact', w.memberId)} /> : null}
                  {w.severity === 'stop' ? <ActionButton primary label="Proposer une replanification" onPress={() => onAction?.('replan', w.memberId)} /> : null}
                  {onOpenMember ? <ActionButton label="Voir le détail" onPress={() => onOpenMember(w.memberId)} /> : null}
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.section}>Participants</Text>
        {rows.map((row) => <Participant key={row.id} onPress={onOpenMember ? () => onOpenMember(row.id) : undefined} row={row} />)}
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Activité du jour</Text>
        {r.feed.map((f, i) => (
          <View key={i} style={styles.feedRow}>
            <Text style={styles.feedTime}>{f.time}</Text>
            <View style={[styles.dot, { backgroundColor: f.kind === 'flag' ? '#FF7A7A' : f.kind === 'late' ? '#FFA45B' : f.kind === 'open' ? '#7FB2FF' : p.primary }]} />
            <Text style={[styles.feedText, styles.flex]}>{f.text}</Text>
          </View>
        ))}
      </View>
      <OptionsSheet onClose={() => setMenu(false)} title="Options du suivi" visible={menu}>
        <OptionGroup label="Afficher" onChange={setFilter} options={FILTERS.map((f) => ({ id: f.id, label: f.label }))} value={filter} />
        <OptionGroup label="Trier par" onChange={setSort} options={SORTS.map((x) => ({ id: x.id, label: x.label }))} value={sort} />
        {onOpenGroup ? <OptionLink hint="Membres, invitations, rôles" icon="people-outline" label="Gérer le groupe" onPress={() => { setMenu(false); onOpenGroup(); }} /> : null}
      </OptionsSheet>
    </ScrollView>
  );
}

function ActionButton({ label, primary, onPress }: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.actionButton, primary && styles.actionPrimary]}>
      <Text style={[styles.actionText, primary && styles.actionTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiDetail}>{detail}</Text>
    </View>
  );
}

function Participant({ row, onPress }: { row: ProgramMemberRow; onPress?: () => void }) {
  const initials = row.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const color = STATE_COLOR[row.state];
  const sub = row.state === 'late' ? `Retard de ${row.lateMinutes} min` : row.state === 'idle' ? 'Non lancée' : row.state === 'stop' ? 'Arrêt enregistré' : row.state === 'wait' ? 'En attente du début' : `Lancée à ${row.startedAt}`;
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={styles.participant}>
      <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
      <View style={styles.flex}>
        <Text style={styles.watchTitle}>{row.name}</Text>
        <Text style={styles.muted}>{sub}</Text>
        {row.state === 'run' || row.state === 'late' ? (
          <View style={[styles.track, { marginTop: 6 }]}><View style={[styles.fill, { backgroundColor: row.state === 'late' ? '#FFA45B' : p.primary, width: `${Math.min(100, row.currentPct)}%` }]} /></View>
        ) : null}
        {row.flag ? <Text style={styles.flag}>⚠ {row.flag.text}</Text> : null}
      </View>
      <View style={styles.right}>
        <Text style={[styles.status, { borderColor: color, color }]}>{STATE_LABEL[row.state]}</Text>
        <Text style={styles.muted}>{row.state === 'stop' ? '—' : `${hours(row.currentMinutes)} · ${row.currentPct} %`}</Text>
      </View>
    </Pressable>
  );
}

// toMinutes est ré-exporté pour les écrans qui calculent l'heure courante.
export { toMinutes };

const p = activePalette;
const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  content: { gap: 10, padding: 12, paddingBottom: 40 },
  flex: { flex: 1, minWidth: 0 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  iconButton: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  headerText: { alignItems: 'center', flex: 1 },
  title: { color: p.text, fontSize: 19, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 13 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 6, padding: 14, ...cardLook(1) },
  badge: { alignSelf: 'flex-start', borderColor: p.primary, borderRadius: 8, borderWidth: 1, color: p.primary, fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 2 },
  big: { color: p.text, fontSize: 24, fontWeight: '800' },
  remaining: { color: p.primary, fontSize: 28, fontWeight: '800' },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 9, height: 8, overflow: 'hidden' },
  fill: { backgroundColor: p.primary, borderRadius: 9, height: '100%' },
  distribution: { gap: 6, marginTop: 6 },
  distItem: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  dot: { borderRadius: 5, height: 10, width: 10 },
  distText: { color: p.textSecondary, flex: 1, fontSize: 14 },
  distCount: { color: p.text, fontSize: 14, fontWeight: '800' },
  steps: { gap: 10 },
  step: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 2, minWidth: 150, padding: 12 },
  stepOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  stepTitle: { color: p.text, fontSize: 15, fontWeight: '800' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, flexBasis: '47%', flexGrow: 1, gap: 2, padding: 12, ...cardLook(1) },
  kpiValue: { color: p.text, fontSize: 28, fontWeight: '800' },
  kpiDetail: { color: p.textMuted, fontSize: 12.5 },
  section: { color: p.text, fontSize: 17, fontWeight: '800' },
  watchItem: { borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 10, paddingTop: 10 },
  sev: { borderRadius: 3, width: 4 },
  tag: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.5 },
  watchTitle: { color: p.text, fontSize: 15, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  actionButton: { alignItems: 'center', borderColor: p.border, borderRadius: 12, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  actionPrimary: { backgroundColor: p.primary, borderColor: p.primary },
  actionText: { color: p.text, fontSize: 13.5, fontWeight: '700' },
  actionTextPrimary: { color: p.primaryText },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { alignItems: 'center', borderColor: p.border, borderRadius: 22, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  chipOn: { backgroundColor: p.primary, borderColor: p.primary },
  chipText: { color: p.textMuted, fontSize: 13.5, fontWeight: '700' },
  chipTextOn: { color: p.primaryText },
  participant: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 10, minHeight: 64, paddingVertical: 10 },
  avatar: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 19, height: 38, justifyContent: 'center', width: 38 },
  avatarText: { color: p.primary, fontSize: 13, fontWeight: '800' },
  right: { alignItems: 'flex-end', gap: 4 },
  status: { borderRadius: 99, borderWidth: 1, fontSize: 12.5, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 3 },
  flag: { color: activePalette.warning, fontSize: 12, fontWeight: '700', marginTop: 4 },
  feedRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 8, paddingVertical: 5 },
  feedTime: { color: p.textMuted, fontSize: 13, width: 44 },
  feedText: { color: p.text, fontSize: 13.5 },
});
