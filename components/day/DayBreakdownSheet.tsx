import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDaySettings } from '@/components/day/useDaySettings';
import { followLevelOf } from '@/utils/followLevel';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { useComfort } from '@/utils/comfort';
import { formatHumanDate } from '@/utils/date';
import { calculateDayScore } from '@/utils/dayScore';
import { LOW_LIMIT, SPAN_SENTENCE, globalThreshold, markOf, validationUnitOf, type DayMark } from '@/utils/dayValidation';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import { useTrackingLevel } from '@/utils/trackingLevel';
import type { Execution, Task } from '@/utils/types';

const GLYPH: Record<DayMark, string> = { y: '✓', o: '◐', n: '✗', t: '…', '': '·' };
const colorOf = (mark: DayMark) => mark === 'y' ? p.success : mark === 'o' ? p.warning : mark === 'n' ? p.danger : p.textMuted;
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/**
 * Toucher un ✓ ◐ ✗ de « Ma journée » : le pourcentage exact du jour, la règle, puis chaque Ling qui le compose
 * (ce qui était prévu ce jour-là, ce qui a été fait, ce qui retire des points).
 */
export function DayBreakdownSheet({ date, tasks, executions, programs = {}, onClose }: {
  date: string | null; tasks: Task[]; executions: Execution[]; programs?: Record<string, readonly ProgramSessionV2[]>; onClose: () => void;
}) {
  const router = useRouter();
  const settings = useDaySettings();
  const { level } = useTrackingLevel();
  const { kidMode, showNumbers } = useComfort();
  const simple = kidMode || level === 'simple';
  const numbers = showNumbers && !kidMode;
  const threshold = globalThreshold(settings);
  const score = useMemo(() => (date ? calculateDayScore(tasks, executions, date, { ...settings, excluded: [] }, new Date(), programs) : null), [date, tasks, executions, settings, programs]);
  if (!date || !score) return <OptionsSheet visible={false} onClose={onClose} title="" />;
  const progress = score.possible > 0 ? score.progress : null;
  const mark = markOf(progress, score.closed, threshold);
  const verdict = progress == null ? 'Rien n’était prévu ce jour-là.'
    : mark === 'y' ? 'Journée validée' : mark === 't' ? 'Journée en cours' : mark === 'n' ? 'Journée ratée' : 'Journée partielle';
  const rows = [...score.entries].sort((a, b) => b.impact - a.impact || a.title.localeCompare(b.title));
  return (
    <OptionsSheet visible onClose={onClose} title={formatHumanDate(date)}>
      <View style={{ gap: 8 }}>
        <View style={{ gap: 2 }}>
          <Text style={[st.verdict, { color: colorOf(mark) }]}>{GLYPH[mark]} {verdict}</Text>
          {progress != null && numbers ? <Text style={st.big}>{fmt(progress)} %</Text> : null}
          {progress != null ? <Text style={st.sub}>{kidMode ? 'Plusieurs engagements comptent ensemble.' : `Moyenne de toutes les Ling prévues ce jour-là · ✓ au-dessus de ${threshold} %, ◐ de ${LOW_LIMIT} à ${threshold} %, ✗ sous ${LOW_LIMIT} %.`}</Text> : null}
        </View>
        {rows.length ? <Text style={st.k}>LES LING DE CE JOUR</Text> : null}
        {rows.map((entry) => {
          const part = entry.weight > 0 ? entry.points / entry.weight * 100 : 0;
          const task = tasks.find((t) => t.id === entry.taskId);
          const m0 = markOf(part, score.closed, threshold);
          const m = followLevelOf(task, settings.defaultFollowLevel) === 'libre' && (m0 === 'o' || m0 === 'n') ? '' as typeof m0 : m0;
          const kind = task ? validationUnitOf(task).kind : 'day';
          const tag = kind === 'occurrence' ? 'occurrence' : kind === 'period' ? 'période' : entry.target > 1 && entry.unit === 'fois' ? `${fmt(entry.target)} créneaux` : 'jour';
          return (
            <Press key={entry.taskId} accessibilityRole="button" accessibilityLabel={`${entry.title}, ouvrir`} onPress={() => { onClose(); router.push({ pathname: '/LingDashboardScreen', params: { taskId: entry.taskId } } as never); }} style={st.row}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={st.name}>{entry.title}</Text>
                {numbers && entry.target ? <Text style={st.sub}>{tag} · {fmt(entry.actual)} / {fmt(entry.target)}{task?.trackingType === 'chronometer' ? ' min' : entry.unit && entry.unit !== 'fois' ? ` ${entry.unit}` : ''}{entry.impact > 0.5 ? ` · −${fmt(entry.impact)} pt` : ''}</Text> : null}
              </View>
              {numbers ? <Text style={st.pct}>{Math.round(part)} %</Text> : null}
              <Text style={[st.mark, { color: colorOf(m) }]}>{GLYPH[m]}</Text>
              <Text style={st.chev}>›</Text>
            </Press>
          );
        })}
        {rows.length && !simple ? <Text style={st.sub}>Chaque Ling compte à sa façon : une journée, une occurrence (hebdomadaire, mensuelle…) ou des créneaux. {SPAN_SENTENCE}</Text> : null}
        {rows.length ? <Text style={st.sub}>{simple ? 'Toucher une Ling pour la voir.' : 'Seules les Ling prévues ce jour-là comptent. Une Ling exclue de « Ma journée » ou un jour de repos n’en fait pas partie. Toucher une Ling pour l’ouvrir.'}</Text> : null}
      </View>
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  verdict: { fontSize: 18, fontWeight: '800' },
  big: { color: p.text, fontSize: 38, fontWeight: '800', lineHeight: 42 },
  k: { color: p.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.7, marginTop: 4 },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  row: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 9, minHeight: 46, paddingVertical: 6 },
  name: { color: p.text, fontSize: 14, fontWeight: '800' },
  pct: { color: p.textMuted, fontSize: 12.5, fontWeight: '700', minWidth: 38, textAlign: 'right' },
  mark: { fontSize: 15, fontWeight: '800', minWidth: 18, textAlign: 'center' },
  chev: { color: p.textMuted, fontSize: 16 },
});
