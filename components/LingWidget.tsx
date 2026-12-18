import { lingAccent } from '@/utils/lingAccent';
import { cardLook } from '@/components/kit/elevation';
import { Pulse } from '@/components/kit/Pulse';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { buildFocusSummary, type FocusSummary } from '@/utils/trackingFocus';
import { todayKey } from '@/utils/date';
import { activePalette as palette } from '@/utils/activePalette';
import { getTrackingTypeLabel } from '@/utils/types';
import { lingOutcome } from '@/utils/lingOutcome';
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

/** Petit badge en indice : résultat d'une Ling terminée (réussie, moyenne, insuffisante). */
export function OutcomeBadge({ task, progress }: { task: Task; progress?: number | null }) {
  const outcome = lingOutcome(task, progress);
  if (!outcome) return null;
  return <View accessibilityLabel={'Terminée : ' + outcome.label} pointerEvents="none" style={[styles.outcome, { backgroundColor: outcome.color }]}>
    <View style={styles.outcomeDot}><Ionicons name={outcome.icon} size={9} color="#fff" /></View>
    <Text style={styles.outcomeText}>{outcome.label}</Text>
  </View>;
}

export function WidgetProgress({ progress }: { progress?: number }) {
  if (progress == null || !Number.isFinite(progress)) return null;
  const value = Math.round(Math.max(0, Math.min(100, progress)));
  return <View style={styles.progressRow} accessibilityLabel={'Progression ' + value + ' %'}>
    <View style={styles.track}><View style={[styles.fill, { width: value + '%' as `${number}%` }]} /></View>
    <Text style={styles.percent}>{value} %</Text>
  </View>;
}

/** Rythme résumé en un signe discret : ▲ en avance, ● dans les temps, ▼ en retard. */
export function rhythmBadge(text?: string): { sign: string; label: string; tone: 'good' | 'mid' | 'bad' } | undefined {
  const t = (text ?? '').toLowerCase();
  if (!t) return undefined;
  if (t.includes('avance') || t.includes('atteinte') || t.includes('au-dessus')) return { sign: '▲', label: 'en avance', tone: 'good' };
  if (t.includes('retard') || t.includes('sous le')) return { sign: '▼', label: 'en retard', tone: 'bad' };
  if (t.includes('dans les temps') || t.includes('dans les seuils') || t.includes('en cours')) return { sign: '●', label: 'en rythme', tone: 'mid' };
  return undefined;
}
/** Teinte légère selon l'urgence : rouge si en retard, orange si l'échéance approche, sinon blanc (défaut). */
export function urgencyOf(task: Pick<Task, 'endDate'>, badge: ReturnType<typeof rhythmBadge>, progress?: number): 'red' | 'orange' | 'none' {
  if (badge?.tone === 'bad') return 'red';
  const end = Date.parse(task.endDate ?? '');
  if (Number.isFinite(end) && (progress ?? 0) < 100) {
    const days = (end - Date.now()) / 86400000;
    if (days >= -1 && days <= 3) return 'orange';
  }
  return 'none';
}
const urgencyBg = { red: 'rgba(194,59,78,0.08)', orange: 'rgba(224,138,40,0.10)', none: undefined } as const;
const urgencyBorder = { red: 'rgba(194,59,78,0.35)', orange: 'rgba(224,138,40,0.40)', none: undefined } as const;
const toneColor = (tone: 'good' | 'mid' | 'bad') => tone === 'good' ? palette.success : tone === 'bad' ? palette.danger : palette.gold;

export function LingWidget({ task, rows, sessions, status, context, onPress, onLongPress, onNamePress, onValuePress, onAction, actionLabel, layout = 'card', isNew }: {
  task: Task; rows: readonly Execution[]; sessions?: readonly ProgramSessionV2[];
  status?: string; context?: string; onPress: () => void; /** Appui long sur la carte : ouvre la fiche (carte d'identité). */ onLongPress?: () => void; /** Un clic sur le nom ouvre la fiche. */ onNamePress?: () => void; /** Toucher la valeur ouvre directement l'exécution. */ onValuePress?: () => void; onAction?: () => void; actionLabel?: string;
  /** « row » : une ligne compacte (liste) ; « card » : carte (grille). */
  layout?: 'card' | 'row'; isNew?: boolean;
}) {
  const model = useLingWidgetSummary(task, rows, sessions);
  const primary = widgetValue(model);
  const badge = rhythmBadge(model?.rhythm.value);
  const badgeView = badge ? <Text style={[styles.rhythm, { color: toneColor(badge.tone) }]}>{badge.sign} {badge.label}</Text> : null;
  const urgency = urgencyOf(task, badge, model?.progress);
  const urgencyStyle = urgency === 'none' ? undefined : { backgroundColor: urgencyBg[urgency], borderColor: urgencyBorder[urgency] };
  const accent = lingAccent(task);
  const accentStyle = accent ? { borderLeftColor: accent, borderLeftWidth: 5 } : undefined;
  const nameNode = (lines: number, extra?: object) => {
    const t = <Text numberOfLines={lines} style={[styles.title, extra]}>{task.title}</Text>;
    return onNamePress ? <Pressable accessibilityRole="link" accessibilityLabel={'Fiche de ' + task.title} onPress={onNamePress} style={extra ? { flexShrink: 1 } : undefined}>{t}</Pressable> : t;
  };
  const newBadge = isNew ? <Text style={styles.newBadge}>NOUVEAU</Text> : null;
  if (layout === 'row') {
    return <View style={[styles.card, isNew && styles.cardNew, urgencyStyle, accentStyle]}>
      <OutcomeBadge task={task} progress={model?.progress} />
      <Pressable accessibilityRole="button" onPress={onPress} onLongPress={onLongPress} delayLongPress={380} style={({ pressed }) => [styles.content, pressed && styles.pressed]}>
        <View style={styles.headingRow}>
          <View style={styles.icon}><Ionicons name={getTrackingIconName(task.trackingType)} size={17} color={palette.primary} /></View>
          <View style={styles.headingText}>
            <View style={styles.titleLine}>{nameNode(2, { flexShrink: 1 })}{newBadge}</View>
            <Text numberOfLines={1} style={styles.meta}>{(status ?? getTrackingTypeLabel(task.trackingType)) + (primary ? ' · ' + primary : '')}</Text>
          </View>
          {badgeView}
        </View>
        <WidgetProgress progress={task.trackingType === 'list_calculated' && task.valueConfig.listeReference === 'aucune' ? undefined : model?.progress} />
      </Pressable>
    </View>;
  }
  return <View style={[styles.card, isNew && styles.cardNew, urgencyStyle, accentStyle]}>
    <OutcomeBadge task={task} progress={model?.progress} />
    <Pressable accessibilityRole="button" onPress={onPress} onLongPress={onLongPress} delayLongPress={380} style={({ pressed }) => [styles.content, pressed && styles.pressed]}>
      {newBadge}
      <View style={styles.headingRow}>
        <View style={styles.icon}><Ionicons name={getTrackingIconName(task.trackingType)} size={19} color={palette.primary} /></View>
        <View style={styles.headingText}>
          {nameNode(2)}
          <Text numberOfLines={1} style={styles.meta}>{status ?? getTrackingTypeLabel(task.trackingType)}</Text>
        </View>
      </View>
      {primary ? <>
        {onValuePress ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Saisir · ' + task.title + ' · ' + primary} hitSlop={6} onPress={onValuePress} style={({ pressed }) => pressed && styles.pressed}>
            <Pulse trigger={String(primary)}><Text numberOfLines={2} style={styles.value}>{primary}</Text></Pulse>
          </Pressable>
        ) : <Pulse trigger={String(primary)}><Text numberOfLines={2} style={styles.value}>{primary}</Text></Pulse>}
        <Text numberOfLines={2} style={styles.meta}>{model?.result.label}</Text>
      </> : null}
      <WidgetProgress progress={task.trackingType === 'list_calculated' && task.valueConfig.listeReference === 'aucune' ? undefined : model?.progress} />
      {context ? <Text numberOfLines={2} style={styles.context}>{context}</Text> : badgeView ?? (model?.rhythm.value ? <Text numberOfLines={2} style={styles.context}>{model.rhythm.value}</Text> : null)}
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
  card: { flex: 1, minWidth: 0, backgroundColor: palette.surface, borderRadius: 15, borderWidth: 1, borderColor: palette.border, ...cardLook(1) },
  content: { flex: 1, gap: 6, padding: 11, minWidth: 0 },
  pressed: { opacity: 0.7 },
  outcome: { position: 'absolute', top: -8, right: 12, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, paddingVertical: 2, paddingLeft: 4, paddingRight: 8 },
  outcomeDot: { width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.28)' },
  outcomeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  cardNew: { borderColor: palette.primary },
  newBadge: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 6, backgroundColor: palette.primary, color: palette.background, fontSize: 12, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  rhythm: { fontSize: 12, fontWeight: '800' },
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
  percent: { color: palette.textSecondary, fontSize: 12, fontVariant: ['tabular-nums'] },
  action: { minHeight: 44, paddingHorizontal: 11, borderTopWidth: 1, borderTopColor: palette.border, flexDirection: 'row', gap: 8,
    alignItems: 'center', justifyContent: 'space-between' },
  actionText: { color: palette.primary, fontWeight: '800', fontSize: 13, flex: 1 },
});
