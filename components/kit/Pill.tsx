import { StyleSheet, Text, View } from 'react-native';
import { activePalette as p } from '@/utils/activePalette';
import { Pulse } from './Pulse';

export type PillTone = 'ok' | 'late' | 'run' | 'up' | 'neutral' | 'warn';
const TONES: Record<PillTone, { fg: string; bg: string }> = {
  ok: { fg: p.success, bg: p.successContainer },
  late: { fg: p.danger, bg: p.dangerContainer },
  run: { fg: p.info, bg: p.infoContainer },
  up: { fg: p.primary, bg: p.primaryContainer },
  warn: { fg: p.warning, bg: p.warningContainer },
  neutral: { fg: p.textSecondary, bg: p.surfaceSecondary },
};

/** Pastille d'état (Réalisée, En retard, En cours…). */
export function Pill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
  const t = TONES[tone];
  return <Pulse trigger={label} strength={1.12} style={{ alignSelf: 'flex-start' }}><View style={[styles.pill, { backgroundColor: t.bg }]}><Text style={[styles.text, { color: t.fg }]} numberOfLines={1}>{label}</Text></View></Pulse>;
}
const styles = StyleSheet.create({ pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }, text: { fontSize: 11.5, fontWeight: '700' } });
