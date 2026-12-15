import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { buildFocusSummary, type FocusSummary } from '@/utils/trackingFocus';
import { todayKey } from '@/utils/date';
import { activePalette as palette } from '@/utils/activePalette';
import { getTrackingTypeLabel } from '@/utils/types';
import { getTrackingIconName } from '@/utils/trackingIcons';
import { subscribeProgramSessions } from '@/services/programSessionsService';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import type { Execution, Task } from '@/utils/types';

export function useLingWidgetSummary(task: Task | null, rows: readonly Execution[], suppliedSessions?: readonly ProgramSessionV2[]) {
  const [loaded, setLoaded] = useState<{ taskId: string; sessions: ProgramSessionV2[] }>();
  const id = task?.trackingType === 'program' ? task.id : undefined;
  const today = todayKey();
  useEffect(() => {
    if (!id || suppliedSessions) return;
    return subscribeProgramSessions(id, (sessions) => setLoaded({ taskId: id, sessions }));
  }, [id, suppliedSessions]);
  const sessions = suppliedSessions ?? (id && loaded?.taskId === id ? loaded.sessions : undefined);
  return useMemo(() => task && (!id || sessions) ? buildFocusSummary(task, rows, today, undefined, sessions) : undefined,
    [task, rows, today, id, sessions]);
}

export function WidgetProgress({ progress }: { progress?: number }) {
  if (progress == null || !Number.isFinite(progress)) return null;
  const value = Math.round(Math.max(0, Math.min(100, progress)));
  return <View style={styles.progressRow} accessibilityLabel={'Progression ' + value + ' %'}>
    <View style={styles.track}><View style={[styles.fill, { width: value + '%' as `${number}%` }]} /></View>
    <Text style={styles.percent}>{value} %</Text>
  </View>;
}

export function LingWidget({ task, rows, sessions, status, context, onPress, onValuePress, onAction, actionLabel }: {
  task: Task; rows: readonly Execution[]; sessions?: readonly ProgramSessionV2[];
  status?: string; context?: string; onPress: () => void; /** Toucher la valeur ouvre directement l'exécution. */ onValuePress?: () => void; onAction?: () => void; actionLabel?: string;
}) {
  const model = useLingWidgetSummary(task, rows, sessions);
  const primary = widgetValue(model);
  return <View style={styles.card}>
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.content, pressed && styles.pressed]}>
      <View style={styles.headingRow}>
        <View style={styles.icon}><Ionicons name={getTrackingIconName(task.trackingType)} size={19} color={palette.primary} /></View>
        <View style={styles.headingText}>
          <Text numberOfLines={2} style={styles.title}>{task.title}</Text>
          <Text numberOfLines={1} style={styles.meta}>{status ?? getTrackingTypeLabel(task.trackingType)}</Text>
        </View>
      </View>
      {primary ? <>
        {onValuePress ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Saisir · ' + task.title + ' · ' + primary} hitSlop={6} onPress={onValuePress} style={({ pressed }) => pressed && styles.pressed}>
            <Text numberOfLines={2} style={styles.value}>{primary}</Text>
          </Pressable>
        ) : <Text numberOfLines={2} style={styles.value}>{primary}</Text>}
        <Text numberOfLines={2} style={styles.meta}>{model?.result.label}</Text>
      </> : null}
      <WidgetProgress progress={task.trackingType === 'list_calculated' && task.valueConfig.listeReference === 'aucune' ? undefined : model?.progress} />
      {context || model?.rhythm.value ? <Text numberOfLines={2} style={styles.context}>{context || model?.rhythm.value}</Text> : null}
    </Pressable>
    {onAction && actionLabel ? <Pressable accessibilityRole="button" accessibilityLabel={actionLabel + ' · ' + task.title}
      onPress={onAction} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{actionLabel}</Text>
      <Ionicons name="chevron-forward" size={14} color={palette.primary} />
    </Pressable> : null}
  </View>;
}

function widgetValue(summary?: FocusSummary) {
  if (!summary) return undefined;
  if (summary.kind === 'program') return summary.result.value + ' séances';
  return summary.result.value;
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0, backgroundColor: palette.surface, borderRadius: 15, borderWidth: 1, borderColor: palette.border },
  content: { flex: 1, gap: 6, padding: 11, minWidth: 0 },
  pressed: { opacity: 0.7 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  headingText: { minWidth: 0, flex: 1, gap: 2 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.primaryContainer },
  title: { color: palette.text, fontSize: 15, fontWeight: '800', lineHeight: 19 },
  meta: { color: palette.textSecondary, fontSize: 12, lineHeight: 16 },
  value: { color: palette.primary, fontSize: 22, lineHeight: 27, fontWeight: '800', fontVariant: ['tabular-nums'] },
  context: { color: palette.textSecondary, fontSize: 13, lineHeight: 18 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  track: { height: 6, flex: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: palette.surfaceElevated },
  fill: { height: '100%', borderRadius: 10, backgroundColor: palette.primary },
  percent: { color: palette.textSecondary, fontSize: 11, fontVariant: ['tabular-nums'] },
  action: { minHeight: 44, paddingHorizontal: 11, borderTopWidth: 1, borderTopColor: palette.border, flexDirection: 'row', gap: 8,
    alignItems: 'center', justifyContent: 'space-between' },
  actionText: { color: palette.primary, fontWeight: '800', fontSize: 13, flex: 1 },
});
