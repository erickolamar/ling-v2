import { StyleSheet, Text, View } from 'react-native';

import { Ring } from '@/components/kit/Ring';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { elevation, shape } from '@/components/kit/elevation';

/** Métrique héroïne de Ma journée : progression du jour + les deux rythmes. */
export function DayHero({ dateLabel, completionPercent, completedCount, totalActions, dayRhythm, globalRhythm, onPress }: {
  dateLabel: string; completionPercent: number; completedCount: number; totalActions: number;
  dayRhythm: string; globalRhythm: string; onPress: () => void;
}) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={`Progression du jour ${completionPercent} %`} onPress={onPress} scale={0.985}
      style={[styles.card, elevation(2)]}>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.eyebrow}>{dateLabel}</Text>
          <Text style={styles.title}>Ma journée</Text>
          <Text style={styles.sub}>{completedCount} engagement{completedCount > 1 ? 's' : ''} sur {totalActions} réalisé{completedCount > 1 ? 's' : ''}</Text>
          <View style={styles.rhythms}>
            <View><Text style={styles.rv}>{dayRhythm}</Text><Text style={styles.rl}>Rythme du jour</Text></View>
            <View style={styles.sep} />
            <View><Text style={styles.rv}>{globalRhythm}</Text><Text style={styles.rl}>Rythme global</Text></View>
          </View>
        </View>
        <Ring value={completionPercent} size={104} stroke={10} caption="du jour" />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.card + 4, padding: 18, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  copy: { flex: 1, minWidth: 0 },
  eyebrow: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  title: { color: p.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 2 },
  sub: { color: p.textSecondary, fontSize: 13, marginTop: 2 },
  rhythms: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  rv: { color: p.primary, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  rl: { color: p.textMuted, fontSize: 11, marginTop: 1 },
  sep: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: p.border },
});
