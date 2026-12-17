import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette, activePalette as p } from '@/utils/activePalette';
import { isTaskPlannedOnDate } from '@/utils/dailyProgress';
import { formatHumanDate, todayKey } from '@/utils/date';
import {
  ficheEvolution,
  ficheOccurrences,
  ficheProgress,
  ficheReporting,
  occurrenceCounts,
  type FicheExec,
  type FicheOccurrence,
} from '@/utils/lingFiche';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';

type View_ = 'main' | 'progress' | 'evolution' | 'echeances' | 'reporting' | 'params' | 'history';
const TITLE: Record<Exclude<View_, 'main'>, string> = {
  progress: 'Progression', evolution: 'Évolution', echeances: 'Échéances', reporting: 'Reporting', params: 'Paramètres', history: 'Historique',
};
const STATE: Record<FicheOccurrence['state'], { label: string; color: string }> = {
  past_done: { label: 'Réalisée', color: activePalette.success},
  past_partial: { label: 'Partielle', color: activePalette.warning},
  past_missed: { label: 'Manquée', color: activePalette.danger},
  today: { label: 'En cours', color: p.gold },
  upcoming: { label: 'À venir', color: p.textMuted },
};
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/**
 * Fiche de Ling (maquette « fiche d'engagement ») : tout se passe dans la même fenêtre,
 * sans nouvelle page. Chaque rubrique s'ouvre en place, avec « ‹ Fiche » pour revenir.
 */
export function LingFicheBody({
  task, executions, unit, paramRows, onExecute, onReport, onAdjust, onEditParams, onOpenReports, onOpenExecution, more, compact,
}: {
  /** Mode allégé : seulement Progression, Évolution, Échéances (les autres pages ont leur écran). */
  compact?: boolean;
  task: Task;
  executions: Execution[];
  unit: string;
  paramRows: { label: string; value: string }[];
  onExecute: () => void;
  onReport: () => void;
  onAdjust?: () => void;
  onEditParams?: () => void;
  onOpenReports: () => void;
  onOpenExecution: (executionId: string) => void;
  /** Actions secondaires (dupliquer, bilan, dossier…), regroupées sous « Plus ». */
  more: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean; disabled?: boolean }[];
}) {
  const [view, setView] = useState<View_>('main');
  const [grain, setGrain] = useState<'week' | 'month'>('week');
  const [moreOpen, setMoreOpen] = useState(false);
  const today = todayKey();
  const rows: FicheExec[] = useMemo(
    () => executions.map((e) => ({ id: e.id, date: e.date, value: getExecutionEffectiveValue(e), status: e.status, reportStatus: e.reportStatus, plannedTime: e.plannedTime })),
    [executions],
  );
  const prog = useMemo(() => ficheProgress(task, rows, today), [task, rows, today]);
  const occ = useMemo(() => ficheOccurrences(task, rows, today, (d) => isTaskPlannedOnDate(task, d)), [task, rows, today]);
  const counts = occurrenceCounts(occ);
  const evo = useMemo(() => ficheEvolution(task, rows, today, grain), [task, rows, today, grain]);
  const rep = ficheReporting(rows);
  const history = useMemo(() => [...executions].sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [executions]);
  const u = unit ? ` ${unit}` : '';

  if (view !== 'main') {
    return (
      <View style={styles.sub}>
        <Pressable accessibilityLabel="Retour à la fiche" onPress={() => setView('main')} style={styles.crumb}>
          <Ionicons name="chevron-back" size={18} color={p.gold} />
          <Text style={styles.crumbText}>Fiche › {TITLE[view]}</Text>
        </Pressable>
        <ScrollView nestedScrollEnabled style={{ maxHeight: 360 }}>
          {view === 'progress' ? (
            <>
              <Line label="Cible" value={`${fmt(prog.target)}${u}`} />
              <Line label="Réalisé" value={`${fmt(prog.done)}${u} · ${prog.percent} %`} />
              <Line label="Reste à réaliser" value={`${fmt(prog.remaining)}${u}`} />
              <Line label="Attendu à ce jour" value={`${fmt(prog.expected)}${u}`} />
              <Line label="Écart" value={`${prog.gap >= 0 ? '+' : '−'}${fmt(Math.abs(prog.gap))}${u}`} warn={prog.gap < 0} />
              <Line label="Jour" value={`${prog.dayIndex} sur ${prog.dayTotal}`} />
            </>
          ) : null}
          {view === 'evolution' ? (
            <>
              <View style={styles.seg}>
                {(['week', 'month'] as const).map((g) => (
                  <Pressable key={g} onPress={() => setGrain(g)} style={[styles.segBtn, grain === g && styles.segOn]}>
                    <Text style={[styles.segText, grain === g && styles.segTextOn]}>{g === 'week' ? 'Semaine' : 'Mois'}</Text>
                  </Pressable>
                ))}
              </View>
              {evo.map((pt) => {
                const max = Math.max(prog.target, 1);
                return (
                  <View key={pt.label} style={styles.evoRow}>
                    <Text style={styles.evoLabel}>{pt.label}</Text>
                    <View style={styles.evoTrack}>
                      <View style={[styles.evoExpected, { width: `${Math.min(100, (pt.expected / max) * 100)}%` }]} />
                      {pt.done != null ? <View style={[styles.evoDone, { width: `${Math.min(100, (pt.done / max) * 100)}%` }]} /> : null}
                    </View>
                    <Text style={styles.evoValue}>{pt.done == null ? '—' : fmt(pt.done)}/{fmt(pt.expected)}</Text>
                  </View>
                );
              })}
              <Text style={styles.hint}>Barre dorée : réalisé cumulé. Trait clair : attendu cumulé.</Text>
            </>
          ) : null}
          {view === 'echeances' ? (
            <>
              <Text style={styles.hint}>{counts.past} passées · {counts.today} aujourd’hui · {counts.upcoming} à venir</Text>
              {occ.length === 0 ? <Text style={styles.hint}>Aucun jour prévu sur la période.</Text> : null}
              {[...occ].sort((a, b) => (a.state === 'upcoming' ? 0 : 1) - (b.state === 'upcoming' ? 0 : 1) || (a.state === 'upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))).slice(0, 60).map((o) => (
                <View key={o.date} style={styles.occ}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.text}>{formatHumanDate(o.date)}{o.time ? ` · ${o.time}` : ''}</Text>
                    <Text style={styles.hint}>{fmt(o.done)} / {fmt(o.target)}{u}</Text>
                  </View>
                  <Text style={[styles.badge, { color: STATE[o.state].color, borderColor: STATE[o.state].color }]}>{STATE[o.state].label}</Text>
                </View>
              ))}
            </>
          ) : null}
          {view === 'reporting' ? (
            <>
              <Line label="Rythme de rapport" value={task.reporting?.frequency || 'À chaque exécution'} />
              <Line label="Envoyés" value={String(rep.sent)} />
              <Line label="Brouillons" value={String(rep.draft)} />
              <Line label="À envoyer" value={String(rep.awaiting)} warn={rep.awaiting > 0} />
              <Text style={styles.hint}>Envoyé et validé sont deux états distincts.</Text>
              <Pressable onPress={onOpenReports} style={styles.linkBtn}><Text style={styles.linkText}>Ouvrir les rapports d’exécution</Text></Pressable>
            </>
          ) : null}
          {view === 'params' ? (
            <>
              {paramRows.map((r) => <Line key={r.label} label={r.label} value={r.value} />)}
              {onEditParams ? <Pressable onPress={onEditParams} style={styles.linkBtn}><Text style={styles.linkText}>Modifier les paramètres</Text></Pressable> : null}
            </>
          ) : null}
          {view === 'history' ? (
            history.length ? history.slice(0, 40).map((e) => (
              <Pressable key={e.id} onPress={() => onOpenExecution(e.id)} style={styles.occ}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.text}>{formatHumanDate(e.date)}</Text>
                  <Text style={styles.hint}>{e.status === 'done' ? 'Fait' : e.status === 'not_done' ? 'Non fait' : 'En attente'}</Text>
                </View>
                <Text style={styles.strong}>{fmt(getExecutionEffectiveValue(e))}{u}</Text>
              </Pressable>
            )) : <Text style={styles.hint}>Aucune exécution pour le moment.</Text>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  const next = occ.find((o) => o.state === 'today' || o.state === 'upcoming');
  const menu: { id: Exclude<View_, 'main'>; icon: keyof typeof Ionicons.glyphMap; value: string }[] = [
    { id: 'progress', icon: 'trending-up-outline', value: `${fmt(prog.done)} / ${fmt(prog.target)}${u}` },
    { id: 'evolution', icon: 'stats-chart-outline', value: 'Réalisé / attendu' },
    { id: 'echeances', icon: 'calendar-outline', value: `${counts.past} passées · ${counts.today} auj. · ${counts.upcoming} à venir` },
    { id: 'reporting', icon: 'document-text-outline', value: rep.awaiting ? `${rep.awaiting} à envoyer` : `${rep.sent} envoyé${rep.sent > 1 ? 's' : ''}` },
    { id: 'params', icon: 'options-outline', value: 'Récapitulatif' },
    { id: 'history', icon: 'time-outline', value: `${executions.length} exécution${executions.length > 1 ? 's' : ''}` },
  ];
  const visible = compact ? menu.filter((m) => ['progress', 'evolution', 'echeances'].includes(m.id)) : menu;
  return (
    <View style={{ gap: 8 }}>
      {next ? <Text style={styles.hint}>Prochaine : {formatHumanDate(next.date)}{next.time ? ` · ${next.time}` : ''}</Text> : null}
      {compact ? null : <View style={styles.actions}>
        <Pressable onPress={onExecute} style={[styles.act, styles.actPrimary]}><Ionicons name="play" size={16} color={p.primaryText} /><Text style={[styles.actText, { color: p.primaryText }]}>Exécuter</Text></Pressable>
        <Pressable onPress={onReport} style={styles.act}><Ionicons name="paper-plane-outline" size={16} color={p.text} /><Text style={styles.actText}>Rendre compte</Text></Pressable>
        {onAdjust ? <Pressable onPress={onAdjust} style={styles.act}><Ionicons name="create-outline" size={16} color={p.text} /><Text style={styles.actText}>Ajuster</Text></Pressable> : null}
      </View>}
      {visible.map((m) => (
        <Pressable key={m.id} onPress={() => setView(m.id)} style={styles.menuRow}>
          <Ionicons name={m.icon} size={18} color={p.gold} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.text}>{TITLE[m.id]}</Text>
            <Text numberOfLines={1} style={styles.hint}>{m.value}</Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color={p.textMuted} />
        </Pressable>
      ))}
      {compact ? null : <Pressable onPress={() => setMoreOpen((v) => !v)} style={styles.menuRow}>
        <Ionicons name="ellipsis-horizontal-circle-outline" size={18} color={p.gold} />
        <Text style={[styles.text, { flex: 1 }]}>Plus</Text>
        <Ionicons name={moreOpen ? 'chevron-up' : 'chevron-down'} size={15} color={p.textMuted} />
      </Pressable>}
      {!compact && moreOpen ? more.map((m) => (
        <Pressable key={m.label} disabled={m.disabled} onPress={m.onPress} style={[styles.menuRow, m.disabled && { opacity: 0.45 }]}>
          <Ionicons name={m.icon} size={17} color={m.danger ? '#FF7A7A' : p.gold} />
          <Text style={[styles.text, { flex: 1 }]}>{m.label}</Text>
          <Ionicons name="chevron-forward" size={14} color={p.textMuted} />
        </Pressable>
      )) : null}
    </View>
  );
}

function Line({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={styles.hint}>{label}</Text>
      <Text style={[styles.strong, warn && { color: activePalette.warning}]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { gap: 8 },
  crumb: { alignItems: 'center', flexDirection: 'row', minHeight: 44 },
  crumbText: { color: p.gold, fontSize: 15, fontWeight: '800' },
  text: { color: p.text, fontSize: 15, fontWeight: '600' },
  strong: { color: p.text, fontSize: 15, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 13 },
  line: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 44 },
  actions: { flexDirection: 'row', gap: 8 },
  act: { alignItems: 'center', borderColor: p.border, borderRadius: 14, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 48, paddingHorizontal: 6 },
  actPrimary: { backgroundColor: p.gold, borderColor: p.gold },
  actText: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  menuRow: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 14, flexDirection: 'row', gap: 10, minHeight: 52, paddingHorizontal: 12 },
  seg: { flexDirection: 'row', gap: 8 },
  segBtn: { alignItems: 'center', borderColor: p.border, borderRadius: 20, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  segOn: { backgroundColor: p.gold, borderColor: p.gold },
  segText: { color: p.textMuted, fontSize: 13.5, fontWeight: '700' },
  segTextOn: { color: p.primaryText },
  evoRow: { alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 36 },
  evoLabel: { color: p.textMuted, fontSize: 12.5, width: 28 },
  evoTrack: { backgroundColor: p.surfaceSecondary, borderRadius: 6, flex: 1, height: 12, justifyContent: 'center', overflow: 'hidden' },
  evoExpected: { backgroundColor: p.border, borderRadius: 6, height: 12, position: 'absolute' },
  evoDone: { backgroundColor: p.gold, borderRadius: 6, height: 8 },
  evoValue: { color: p.text, fontSize: 12.5, textAlign: 'right', width: 74 },
  occ: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: 1, flexDirection: 'row', gap: 8, minHeight: 52 },
  badge: { borderRadius: 99, borderWidth: 1, fontSize: 12, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 3 },
  linkBtn: { alignItems: 'center', borderColor: p.gold, borderRadius: 14, borderWidth: 1, justifyContent: 'center', marginTop: 8, minHeight: 48 },
  linkText: { color: p.gold, fontSize: 14, fontWeight: '800' },
});
