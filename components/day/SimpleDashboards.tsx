import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import { useComfort } from '@/utils/comfort';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateSheet } from '@/components/DateSheet';
import { DaysValidatedCard, useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { WeekMarks } from '@/components/day/WeekMarks';
import { Press } from '@/components/kit/Press';
import { Ring } from '@/components/kit/Ring';
import { cardLook } from '@/components/kit/elevation';
import { subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { executionRoute } from '@/utils/executionNavigation';
import { keepsOwnDashboard, usesStandardPath } from '@/utils/lingActions';
import { weekDates, type DayMark } from '@/utils/simpleWeek';
import { hasDayScore } from '@/utils/dayValidation';
import { useTrackingLevel } from '@/utils/trackingLevel';
import type { Execution, Task, TrackingType } from '@/utils/types';

/** Types dont le tableau de bord passe en « parole tenue » ; Rechute, Chrono comptage, Programme, Todo, listes gardent le leur. */
const SIMPLE_TYPES: TrackingType[] = ['execution', 'valeur_simple', 'counter', 'chronometer', 'pointage'];
export const hasSimpleDashboard = (task: Task) => SIMPLE_TYPES.includes(task.trackingType) && !keepsOwnDashboard(task);

function useTaskData(taskId?: string) {
  const [task, setTask] = useState<Task | null | undefined>(undefined);
  const [executions, setExecutions] = useState<Execution[]>([]);
  useEffect(() => {
    if (!taskId) { setTask(null); return undefined; }
    const a = subscribeTaskById(taskId, (t) => setTask(t ?? null), () => setTask(null));
    const b = subscribeExecutionsForTask(taskId, setExecutions, () => undefined);
    return () => { a(); b(); };
  }, [taskId]);
  return { task, executions };
}

/**
 * Au niveau « Simple », affiche `simple` à la place de l'écran existant (`children`), sauf si l'utilisateur
 * demande « Voir les détails » ou si le type de Ling garde son propre écran.
 */
export function SimpleGate({ taskId, enabled = true, kind, executionId, children }: { taskId?: string; enabled?: boolean; kind: 'dashboard' | 'report'; executionId?: string; children: ReactNode }) {
  const { level, ready } = useTrackingLevel();
  const active = enabled && !!taskId && level === 'simple';
  const { task, executions } = useTaskData(active ? taskId : undefined);
  const [details, setDetails] = useState(false);
  if (!active || details) return <>{children}</>;
  if (!ready || task === undefined) return null;
  // Parcours standard : le même tableau de bord à tous les niveaux d'affichage.
  if (!task || !hasSimpleDashboard(task) || (kind === 'dashboard' && (usesStandardPath(task) || (hasClosureReport(task) && isLingClosed(task))))) return <>{children}</>;
  return kind === 'dashboard'
    ? <SimpleLingDashboard task={task} executions={executions} onDetails={() => setDetails(true)} />
    : <SimpleReport task={task} execution={executions.find((e) => e.id === executionId)} onDetails={() => setDetails(true)} />;
}

function Header({ title, sub }: { title: string; sub?: string }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Press accessibilityRole="button" accessibilityLabel="Retour" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/accueil' as never))} style={styles.back}>
        <Ionicons name="chevron-back" size={18} color={p.text} /><Text style={styles.backText}>Retour</Text>
      </Press>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} accessibilityRole="header" style={styles.title}>{title}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** Tableau de bord d'une Ling au niveau « Simple » : une seule question, parole tenue ou non. */
function SimpleLingDashboard({ task, executions, onDetails }: { task: Task; executions: Execution[]; onDetails: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const today = todayKey();
  const settings = useDaySettings();
  const { days } = useLingDays(task, executions, settings);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const scored = hasDayScore(days);
  const stats = useMemo(() => {
    const monthStart = `${today.slice(0, 7)}-01`;
    const marks: DayMark[] = days.filter((d) => d.date >= monthStart).map((d) => d.mark);
    const planned = marks.filter((m) => m === 'y' || m === 'o' || m === 'n').length;
    const kept = marks.filter((m) => m === 'y').length;
    // Meilleure série de jours tenus sur les 60 derniers jours.
    let best = 0, run = 0;
    for (let i = 59; i >= 0; i -= 1) {
      const m = byDate.get(addDays(today, -i))?.mark ?? '';
      if (m === 'y') { run += 1; best = Math.max(best, run); } else if (m === 'o' || m === 'n') run = 0;
    }
    const weeks = [3, 2, 1, 0].map((k) => weekDates(addDays(today, -7 * k)).map((d): DayMark => (d > today ? '' : byDate.get(d)?.mark ?? '')));
    return { planned, kept, best, weeks };
  }, [days, byDate, today]);
  const percent = stats.planned ? (stats.kept / stats.planned) * 100 : 0;
  const { showNumbers } = useComfort();
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <DateSheet task={task} date={dateOpen} rows={executions} onClose={() => setDateOpen(null)} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <Header title={task.title} />
        {scored ? <DaysValidatedCard task={task} rows={executions} /> : (
        <View style={[styles.card, cardLook(1), { alignItems: 'center' }]}>
          <Text style={styles.eyebrow}>CE MOIS-CI</Text>
          <View style={styles.ringWrap}>
            <Ring value={percent} size={150} stroke={14} showValue={false} color={p.success} />
            <View style={styles.ringCenter} pointerEvents="none">
              <Text style={styles.ringNum}>{showNumbers ? `${stats.kept}/${stats.planned}` : stats.planned && stats.kept >= stats.planned ? '✓' : '…'}</Text>
              {showNumbers ? <Text style={styles.ringCap}>jours tenus</Text> : null}
            </View>
          </View>
          <Text style={styles.say}>{stats.planned ? (showNumbers ? `Vous avez tenu parole ${stats.kept} jour${stats.kept > 1 ? 's' : ''} sur ${stats.planned}.` : 'Voici votre mois en un coup d’œil.') : 'Rien d’attendu pour l’instant ce mois-ci.'}</Text>
          {stats.best > 1 && showNumbers ? <Text style={styles.saySub}>Votre meilleure série : {stats.best} jours.</Text> : null}
        </View>
        )}
        <View style={[styles.card, cardLook(1), { gap: 10 }]}>
          <Text style={styles.eyebrow}>MES 4 DERNIÈRES SEMAINES</Text>
          {stats.weeks.map((marks, i) => <WeekMarks key={i} marks={marks} dates={weekDates(addDays(today, -7 * (3 - i)))} onDay={(d) => setDateOpen(d)} />)}
        </View>
        <Press accessibilityRole="button" onPress={() => router.push(executionRoute(task, { openExecution: true }) as never)} style={styles.cta}>
          <Text style={styles.ctaText}>Déclarer aujourd’hui</Text>
        </Press>
        <Press accessibilityRole="button" onPress={onDetails}><Text style={styles.link}>Voir les détails (facultatif) ›</Text></Press>
      </ScrollView>
    </View>
  );
}

/** Rapport d'exécution au niveau « Simple » : « Fait : parole tenue », la note, les détails en option. */
function SimpleReport({ task, execution, onDetails }: { task: Task; execution?: Execution; onDetails: () => void }) {
  const insets = useSafeAreaInsets();
  const done = execution ? execution.status !== 'not_done' : true;
  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <Header title={task.title} sub={execution ? formatHumanDate(execution.date) : undefined} />
        <View style={[styles.card, cardLook(1), { alignItems: 'center', paddingVertical: 24 }]}>
          <View style={[styles.badge, { backgroundColor: done ? p.success : p.danger }]}>
            <Ionicons name={done ? 'checkmark' : 'close'} size={34} color="#fff" />
          </View>
          <Text style={styles.say}>{done ? 'Fait : parole tenue.' : 'Pas fait cette fois.'}</Text>
          {execution ? <Text style={styles.saySub}>{done ? 'Réalisé' : 'Prévu'} le {formatHumanDate(execution.date)}</Text> : null}
        </View>
        {execution?.note ? (
          <View style={[styles.card, cardLook(1)]}>
            <Text style={styles.eyebrow}>NOTE</Text>
            <Text style={styles.note}>{execution.note}</Text>
          </View>
        ) : null}
        <Press accessibilityRole="button" onPress={onDetails}><Text style={styles.link}>Voir les détails (facultatif) ›</Text></Press>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  scroll: { paddingHorizontal: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  back: { flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10 },
  backText: { color: p.text, fontSize: 13, fontWeight: '800' },
  title: { color: p.text, fontSize: 21, fontWeight: '800' },
  sub: { color: p.textSecondary, fontSize: 12.5 },
  card: { backgroundColor: p.surface, borderRadius: 18, borderWidth: 1, borderColor: p.border, padding: 14, gap: 8 },
  eyebrow: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  ringWrap: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center' },
  ringNum: { color: p.text, fontSize: 32, fontWeight: '800' },
  ringCap: { color: p.textSecondary, fontSize: 12, fontWeight: '600' },
  say: { color: p.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  saySub: { color: p.textSecondary, fontSize: 13, textAlign: 'center' },
  cta: { backgroundColor: p.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
  link: { color: p.primary, fontSize: 13.5, fontWeight: '800', textAlign: 'center', paddingVertical: 6 },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  note: { color: p.text, fontSize: 14 },
});
