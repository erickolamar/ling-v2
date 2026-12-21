import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { activePalette as p } from '@/utils/activePalette';
import { isRuleFrequency, ruleLabel, ruleSpec } from '@/utils/frequencyRules';
import { countPlannedOccurrences, countSimpleTargetOccurrences, type Task } from '@/utils/types';

/** Libellé de la fréquence enregistrée (même texte que dans le paramétrage). */
export function frequencyText(frequency?: string): string {
  const f = frequency || 'once';
  if (f === 'once' || f.startsWith('duration:')) return 'Ponctuelle';
  if (f === 'daily') return 'Tous les jours';
  if (f === 'weekly') return 'Toutes les semaines';
  if (f === 'monthly') return 'Tous les mois';
  if (f === 'yearly') return 'Tous les ans';
  if (f === 'weekdays') return 'Jours de semaine';
  if (f.startsWith('weekdays:')) return `Jours : ${f.slice(9).split(',').filter(Boolean).join(', ')}`;
  if (isRuleFrequency(f)) return ruleLabel(ruleSpec(f));
  if (f.startsWith('custom:')) return 'Personnalisée';
  return f;
}

const nf = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n);

/**
 * Les réglages de base de toute Ling, en tête : fréquence, objectif, nombre d'occurrences et cible par occurrence.
 * Ce sont les valeurs déjà enregistrées : rien n'est recalculé ici sauf le nombre d'occurrences (fonction existante).
 */
export function RhythmBlock({ task, unit, onPress }: { task: Pick<Task, 'startDate' | 'endDate' | 'targetValue' | 'reporting' | 'valueConfig' | 'trackingType' | 'followLevel'>; unit?: string; onPress?: () => void }) {
  const u = unit ? ` ${unit}` : '';
  const frequency = task.reporting?.frequency ?? 'once';
  const simple = ['simple', 'execution', 'list_calculated'].includes(String(task.trackingType));
  const occ = task.startDate && task.endDate
    ? (simple ? countSimpleTargetOccurrences(task.startDate, task.endDate) : countPlannedOccurrences(task.startDate, task.endDate, frequency))
    : undefined;
  const objective = Number(task.targetValue);
  const per = simple ? Number(task.valueConfig?.pointageTarget) : occ && objective > 0 ? objective / occ : 0;
  const cells: { k: string; v: string }[] = [
    { k: 'FRÉQUENCE', v: task.followLevel === 'sans_suivi' && (frequency === 'once' || !frequency) ? 'Facultative' : frequencyText(frequency) },
    { k: 'OBJECTIF', v: objective > 0 ? `${nf(objective)}${u}` : 'À définir' },
    { k: 'OCCURRENCES', v: occ ? String(occ) : '—' },
    { k: 'CIBLE PAR OCCURRENCE', v: per > 0 ? `${nf(per)}${u}` : '—' },
  ];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Rythme : fréquence, objectif, occurrences et cible" disabled={!onPress} onPress={onPress} style={st.box}>
      <View style={st.grid}>
        {cells.map((c) => (
          <View key={c.k} style={st.cell}>
            <Text style={st.k}>{c.k}</Text>
            <Text style={st.v} numberOfLines={2}>{c.v}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: p.surface, borderColor: p.primary, borderRadius: 16, borderWidth: 1.5, padding: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flexBasis: '46%', flexGrow: 1, gap: 2 },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  v: { color: p.text, fontSize: 16, fontWeight: '800' },
});
