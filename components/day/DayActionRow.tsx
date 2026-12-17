import { AnimatedFill } from '@/components/kit/AnimatedFill';
import { cardLook, cardSkin } from '@/components/kit/elevation';
import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';
import type { ComponentProps } from 'react';

import { activePalette as p } from '@/utils/activePalette';
import { Pill, type PillTone } from '@/components/kit/Pill';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type DayActionData = {
  icon: IconName;
  title: string;
  timeLabel: string;
  percent: number;
  expectedPercent?: number;
  progressLabel: string;
  rhythm: string;
  rhythmTone: 'ok' | 'late' | 'none';
  status: string;
  tone: PillTone;
  accent: string;
  /** Couleur choisie pour cette Ling (point devant le titre, teinte de l'icône). */
  tint?: string;
};

const ACTION_W = 68;
const OPEN = -ACTION_W * 3;

/** Ligne ou carte d'une Ling dans Ma journée. Balayage à gauche : Fait · Lancer · Plus. */
export function DayActionRow({ data, layout, onPress, onDone, onLaunch, onMore }: {
  data: DayActionData; layout: 'row' | 'card';
  onPress: () => void; onDone: () => void; onLaunch: () => void; onMore: () => void;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const base = useRef(0);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_, g) => x.setValue(Math.max(OPEN - 20, Math.min(0, base.current + g.dx))),
    onPanResponderRelease: (_, g) => {
      const next = base.current + g.dx < OPEN / 2 ? OPEN : 0;
      base.current = next;
      Animated.spring(x, { toValue: next, useNativeDriver: false, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(x, { toValue: base.current, useNativeDriver: false }).start(); },
  })).current;
  const close = () => { base.current = 0; Animated.timing(x, { toValue: 0, duration: 160, useNativeDriver: false }).start(); };
  const run = (fn: () => void) => () => { close(); fn(); };
  const pct = Math.max(0, Math.min(100, Math.round(data.percent)));
  const rColor = data.rhythmTone === 'ok' ? p.success : data.rhythmTone === 'late' ? p.danger : p.textMuted;
  const bar = (
    <View style={styles.track}>
      <AnimatedFill percent={pct} style={styles.fill} />
      {layout === 'card' && data.expectedPercent != null
        ? <View style={[styles.tick, { left: `${Math.max(0, Math.min(100, data.expectedPercent))}%` }]} /> : null}
    </View>
  );
  return (
    <View style={styles.shell}>
    <View style={styles.wrap}>
      <Animated.View pointerEvents="box-none" style={[styles.actions, { opacity: x.interpolate({ inputRange: [-12, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Fait · ${data.title}`} onPress={run(onDone)} style={[styles.act, { backgroundColor: p.success }]}>
          <AliveCheck size={20} color="#fff" /><Text style={styles.actText}>Fait</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Lancer · ${data.title}`} onPress={run(onLaunch)} style={[styles.act, { backgroundColor: p.primary }]}>
          <Ionicons name="play" size={18} color={p.primaryText} /><Text style={[styles.actText, { color: p.primaryText }]}>Lancer</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Plus · ${data.title}`} onPress={run(onMore)} style={[styles.act, { backgroundColor: p.textSecondary }]}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#fff" /><Text style={styles.actText}>Plus</Text>
        </Pressable>
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={[styles.front, layout === 'row' ? styles.frontRow : styles.frontCard, { transform: [{ translateX: x }] }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${data.title}, ${data.status}`} onPress={onPress} style={{ flexDirection: 'row' }}>
          {layout === 'row' ? <View style={[styles.stripe, { backgroundColor: data.accent }]} /> : null}
          <View style={styles.inner}>
            {layout === 'row' ? (
              <>
                <View style={styles.titleLine}>
                  {data.tint ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: data.tint, marginRight: 6, alignSelf: 'center' }} /> : null}
                  <Text numberOfLines={1} style={[styles.title, { flexShrink: 1 }]}>{data.title}</Text>
                  <Text style={styles.time}>{data.timeLabel}</Text>
                </View>
                {bar}
                <View style={styles.foot}>
                  <Text numberOfLines={1} style={[styles.rhythm, { color: rColor }]}>{data.rhythmTone === 'ok' ? 'Dans le rythme' : data.rhythmTone === 'late' ? 'À rattraper' : ''}</Text>
                  <Pill label={data.status} tone={data.tone} />
                </View>
              </>
            ) : (
              <>
                <View style={styles.titleLine}>
                  <View style={styles.icon}><Ionicons name={data.icon} size={17} color={data.tint ?? p.primary} /></View>
                  <Text numberOfLines={1} style={styles.title}>{data.title}</Text>
                </View>
                {bar}
                <View style={styles.cols}>
                  <Col label="Progression" value={data.progressLabel} sub={`${pct} %`} />
                  <Col label="Rythme du jour" value={data.rhythm.replace(/^rythme /i, '')} sub="" color={rColor} />
                  <Col label="Statut" value={data.status} sub={data.timeLabel} color={data.tone === 'late' ? p.danger : data.tone === 'ok' ? p.success : p.text} />
                </View>
              </>
            )}
          </View>
        </Pressable>
      </Animated.View>
    </View>
    </View>
  );
}

function Col({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <View style={styles.col}>
      <Text numberOfLines={1} style={styles.cLabel}>{label}</Text>
      <Text numberOfLines={1} style={[styles.cValue, color ? { color } : null]}>{value}</Text>
      {sub ? <Text numberOfLines={1} style={styles.cSub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { marginTop: 8, borderRadius: 14, ...cardLook(1) },
  wrap: { borderRadius: 14, overflow: 'hidden' },
  actions: { position: 'absolute', top: 0, bottom: 0, right: 0, width: ACTION_W * 3, flexDirection: 'row' },
  act: { width: ACTION_W, alignItems: 'center', justifyContent: 'center', gap: 2 },
  actText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  front: { backgroundColor: p.surface, ...cardSkin(), borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: 'hidden', ...cardLook(1) },
  frontRow: {},
  frontCard: {},
  stripe: { width: 4 },
  inner: { flex: 1, padding: 12, gap: 8 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 30, height: 30, borderRadius: 10, backgroundColor: p.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: p.text, fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  time: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  track: { height: 6, borderRadius: 6, backgroundColor: p.surfaceSecondary, justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, height: 6, borderRadius: 6, backgroundColor: p.primary },
  tick: { position: 'absolute', top: -2, bottom: -2, width: 2, borderRadius: 1, backgroundColor: p.text, opacity: 0.55 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rhythm: { fontSize: 12, fontWeight: '700', flex: 1 },
  cols: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, minWidth: 0, backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 7 },
  cLabel: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  cValue: { color: p.text, fontSize: 13, fontWeight: '800' },
  cSub: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
});
