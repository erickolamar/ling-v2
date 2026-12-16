import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { activePalette as p } from '@/utils/activePalette';
import { cardLook, shape } from './elevation';
import { AnimatedFill } from './AnimatedFill';
import { Enter } from './Enter';
import { Pill, type PillTone } from './Pill';
import { Pulse } from './Pulse';
import { Press } from './Press';

type IconName = ComponentProps<typeof Ionicons>['name'];
/** Rythme d'une Ling : réalisé contre attendu, avec l'écart. */
export type RhythmInfo = { value: string; gap: string; tone: 'ok' | 'late' | 'none' };

export type LingCardProps = {
  index?: number;
  icon: IconName;
  title: string;
  meta: string;
  status: string;
  tone: PillTone;
  percent: number;
  /** Position attendue à cette heure sur la barre (0–100). */
  expectedPercent?: number;
  valueLabel: string;
  rhythmDay?: RhythmInfo;
  rhythmGlobal?: RhythmInfo;
  actionLabel?: string;
  onPress: () => void;
  onAction?: () => void;
};

/** Carte d'une Ling dans la journée : icône, titre, méta, état, progression. */
export function LingCard({ index = 0, icon, title, meta, status, tone, percent, expectedPercent, valueLabel, rhythmDay, rhythmGlobal, actionLabel, onPress, onAction }: LingCardProps) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <Enter index={index}>
      <View style={[styles.card, cardLook(1)]}>
        <Press accessibilityRole="button" accessibilityLabel={`${title}, ${status}, ${valueLabel}`} onPress={onPress} style={styles.main}>
          <View style={styles.icon}><Ionicons name={icon} size={20} color={p.primary} /></View>
          <View style={styles.body}>
            <Text numberOfLines={1} style={styles.title}>{title}</Text>
            <Text numberOfLines={1} style={styles.meta}>{meta}</Text>
          </View>
          <Pill label={status} tone={tone} />
        </Press>
        <View style={styles.metrics}>
          <View style={styles.track}>
            <AnimatedFill percent={pct} style={styles.fill} />
            {expectedPercent != null ? <View style={[styles.tick, { left: `${Math.max(0, Math.min(100, expectedPercent))}%` }]} /> : null}
          </View>
          <View style={styles.cols}>
            <Metric label="Progression" value={valueLabel} gap={`${pct} %`} tone="none" />
            {rhythmDay ? <Metric label="Rythme du jour" value={rhythmDay.value} gap={rhythmDay.gap} tone={rhythmDay.tone} /> : null}
            {rhythmGlobal ? <Metric label="Rythme global" value={rhythmGlobal.value} gap={rhythmGlobal.gap} tone={rhythmGlobal.tone} /> : null}
          </View>
        </View>
        {onAction && actionLabel ? <Press onPress={onAction} feedback="select" style={styles.action} accessibilityRole="button" accessibilityLabel={`${actionLabel} · ${title}`}>
          <Text style={styles.actionText}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={p.primary} />
        </Press> : null}
      </View>
    </Enter>
  );
}

function Metric({ label, value, gap, tone }: { label: string; value: string; gap: string; tone: 'ok' | 'late' | 'none' }) {
  const color = tone === 'ok' ? p.success : tone === 'late' ? p.danger : p.textMuted;
  return (
    <View style={styles.metric}>
      <Text numberOfLines={1} style={styles.mLabel}>{label}</Text>
      <Pulse trigger={value} style={{ alignSelf: 'flex-start' }}><Text numberOfLines={1} style={styles.mValue}>{value}</Text></Pulse>
      <Text numberOfLines={1} style={[styles.mGap, { color }]}>{gap}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.card, marginTop: 10, overflow: 'hidden' },
  main: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingBottom: 6, minHeight: 70 },
  metrics: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  cols: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, minWidth: 0, backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 7, gap: 1 },
  mLabel: { color: p.textMuted, fontSize: 10.5, fontWeight: '600' },
  mValue: { color: p.text, fontSize: 13.5, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.2 },
  mGap: { fontSize: 10.5, fontWeight: '700' },
  tick: { position: 'absolute', top: -2, bottom: -2, width: 2, borderRadius: 1, backgroundColor: p.text, opacity: 0.55 },
  icon: { width: 46, height: 46, borderRadius: shape.icon + 9, backgroundColor: p.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: p.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  meta: { color: p.textMuted, fontSize: 12.5 },
  track: { height: 6, borderRadius: 6, backgroundColor: p.surfaceSecondary, justifyContent: 'center' },
  fill: { height: 6, borderRadius: 6, backgroundColor: p.primary, position: 'absolute', left: 0 },
  action: { minHeight: 44, paddingHorizontal: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: p.surfaceSecondary },
  actionText: { color: p.primary, fontWeight: '800', fontSize: 13, flex: 1 },
});
