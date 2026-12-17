import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { Press } from '@/components/kit/Press';
import { MOTION, useCountUp } from '@/utils/motion';
import { cardLook } from '@/components/kit/elevation';
import { activePalette as p } from '@/utils/activePalette';

/** Cartes de synthèse (« widgets ») des quatre onglets : anneau, courbe, barres, tuiles, régularité. */

export function WidgetCard({ children, style, onPress, label }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string;
}) {
  if (onPress) {
    return <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.card, style]}>{children}</Press>;
  }
  return <View accessibilityLabel={label} style={[styles.card, style]}>{children}</View>;
}

export function WidgetRing({ value, size = 92, stroke = 9, color = p.primary, text, caption }: {
  value: number; size?: number; stroke?: number; color?: string; text?: string; caption?: string;
}) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  const shown = useCountUp(safe, MOTION.fill);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <View style={{ height: size, width: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={p.surfaceSecondary} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${(circumference * shown) / 100} ${circumference}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <Text style={[styles.ringValue, { fontSize: Math.max(13, size / 4.2) }]}>{text ?? `${shown} %`}</Text>
        {caption ? <Text style={styles.ringCaption}>{caption}</Text> : null}
      </View>
    </View>
  );
}

export function WidgetSpark({ points, color = p.primary, width = 130, height = 36 }: {
  points: number[]; color?: string; width?: number; height?: number;
}) {
  const values = points.filter((value) => Number.isFinite(value));
  if (values.length < 2) return <View style={{ height }} />;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => {
    const x = (index * width) / (values.length - 1);
    const y = height - 3 - ((value - min) / span) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Polyline points={coords.join(' ')} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Barres du jour (valeurs en %) : vert au-dessus de 60 %, orange au-dessus de 30 %, rouge en dessous. */
export function WidgetBars({ values, labels, height = 56 }: { values: number[]; labels: string[]; height?: number }) {
  const grow = useCountUp(100, MOTION.fill) / 100;
  return (
    <View>
      <View style={[styles.bars, { height }]}>
        {values.map((value, index) => {
          const safe = Math.max(0, Math.min(100, value)) * grow;
          const color = safe >= 60 ? p.success : safe >= 30 ? p.warning : safe > 0 ? p.danger : p.surfaceSecondary;
          return <View key={index} style={[styles.bar, { backgroundColor: color, height: `${Math.max(4, safe)}%` as `${number}%` }]} />;
        })}
      </View>
      <View style={styles.barLabels}>
        {labels.map((label, index) => <Text key={index} style={styles.barLabel}>{label}</Text>)}
      </View>
    </View>
  );
}

export function WidgetTiles({ items }: {
  items: { key: string; value: string; label: string; color?: string; onPress?: () => void }[];
}) {
  return (
    <View style={styles.tiles}>
      {items.map((item) => (
        <WidgetCard key={item.key} style={styles.tile} onPress={item.onPress} label={`${item.label} : ${item.value}`}>
          <TileValue value={item.value} color={item.color} />
          <Text numberOfLines={2} style={styles.tileLabel}>{item.label}</Text>
        </WidgetCard>
      ))}
    </View>
  );
}

/** Régularité : une case par jour (0 = manqué, 1 = partiel, 2 = tenu, null = hors période). */
/** Une tuile dont la valeur est un nombre le fait monter en comptant. */
function TileValue({ value, color }: { value: string; color?: string }) {
  const numeric = /^-?\d+$/.test(value.trim()) ? Number(value.trim()) : null;
  const shown = useCountUp(numeric ?? 0, MOTION.count);
  return (
    <Text style={[styles.tileValue, color ? { color } : null]}>
      {numeric == null ? value : shown.toLocaleString('fr-FR')}
    </Text>
  );
}

export function WidgetHeat({ days, legend = ['manqué', 'partiel', 'tenu'] }: { days: (number | null)[]; legend?: [string, string, string] | string[] }) {
  const tone = (value: number | null) => (value == null ? p.surfaceSecondary : value >= 2 ? p.success : value >= 1 ? p.warning : p.dangerContainer);
  return (
    <View>
      <View style={styles.heat}>
        {days.map((value, index) => <View key={index} style={[styles.heatCell, { backgroundColor: tone(value) }]} />)}
      </View>
      <View style={styles.legend}>
        <View style={[styles.legendDot, { backgroundColor: p.dangerContainer }]} /><Text style={styles.legendText}>{legend[0]}</Text>
        <View style={[styles.legendDot, { backgroundColor: p.warning }]} /><Text style={styles.legendText}>{legend[1]}</Text>
        <View style={[styles.legendDot, { backgroundColor: p.success }]} /><Text style={styles.legendText}>{legend[2]}</Text>
      </View>
    </View>
  );
}

export function WidgetLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function WidgetValue({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[styles.value, color ? { color } : null]}>{children}</Text>;
}

export function WidgetHint({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[styles.hint, color ? { color } : null]}>{children}</Text>;
}

export function WidgetRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function WidgetAction({ label, icon, onPress }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.action}>
      {icon ? <Ionicons name={icon} size={15} color={p.primaryText} /> : null}
      <Text style={styles.actionText}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, flex: 1, gap: 2, minWidth: 0, padding: 12, ...cardLook(1) },
  row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  label: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  value: { color: p.text, fontSize: 24, fontWeight: '800', marginVertical: 2 },
  hint: { color: p.textMuted, fontSize: 12 },
  ringValue: { color: p.text, fontWeight: '800' },
  ringCaption: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  bars: { alignItems: 'flex-end', flexDirection: 'row', gap: 8, marginTop: 8 },
  bar: { borderRadius: 5, flex: 1, minHeight: 3 },
  barLabels: { flexDirection: 'row', gap: 8, marginTop: 4 },
  barLabel: { color: p.textMuted, flex: 1, fontSize: 12, textAlign: 'center' },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { alignItems: 'center' },
  tileValue: { color: p.text, fontSize: 22, fontWeight: '800' },
  tileLabel: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
  heat: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  heatCell: { borderRadius: 5, flexBasis: '12%', flexGrow: 1, height: 16 },
  legend: { alignItems: 'center', flexDirection: 'row', gap: 5, marginTop: 8 },
  legendDot: { borderRadius: 4, height: 12, marginLeft: 6, width: 12 },
  legendText: { color: p.textMuted, fontSize: 12 },
  action: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: p.primary, borderRadius: 12, flexDirection: 'row', gap: 6, marginTop: 8, minHeight: 36, paddingHorizontal: 12 },
  actionText: { color: p.primaryText, fontSize: 13, fontWeight: '800' },
});
