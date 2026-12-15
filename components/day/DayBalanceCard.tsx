import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { dayColors } from '@/utils/dayTheme';
import { elevation, shape } from '@/components/kit/elevation';
import { Press } from '@/components/kit/Press';

export function DayBalanceCard({ completed, total, percent, onPress }: { completed: number; total: number; percent: number; onPress: () => void }) {
  return (
    <View style={[styles.card, elevation(1)]}>
      <View style={styles.iconTile}><Ionicons name="stats-chart-outline" size={22} color={dayColors.green} /></View>
      <View style={styles.copy}>
        <Text style={styles.eyebrow}>Bilan provisoire du jour</Text>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>{completed}/{total} engagements réalisés</Text>
        <Text style={styles.meta}>Progression globale : {percent} %</Text>
      </View>
      <Press accessibilityRole="button" onPress={onPress} style={styles.button}><Text style={styles.buttonText}>Voir le rapport ›</Text></Press>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: shape.card, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, marginTop: 12, padding: 14 },
  iconTile: { alignItems: 'center', backgroundColor: dayColors.greenSoft, borderRadius: 999, height: 46, justifyContent: 'center', width: 46 },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  eyebrow: { color: dayColors.gold, fontSize: 11.5, fontWeight: '800' },
  value: { color: dayColors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  meta: { color: dayColors.textMuted, fontSize: 12 },
  button: { alignItems: 'center', borderColor: dayColors.gold, borderRadius: 999, borderWidth: 1.5, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  buttonText: { color: dayColors.gold, fontSize: 12.5, fontWeight: '800' },
});
