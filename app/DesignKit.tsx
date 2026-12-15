import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DayBalanceCard } from '@/components/day/DayBalanceCard';
import { DayHero } from '@/components/day/DayHero';
import { DayPeriodSelector } from '@/components/day/DayPeriodSelector';
import { DayStatsRow } from '@/components/day/DayStatsRow';
import { Enter } from '@/components/kit/Enter';
import { Logo, type LogoVariant } from '@/components/kit/Logo';
import { LingCard } from '@/components/kit/LingCard';
import { Pill } from '@/components/kit/Pill';
import { Ring } from '@/components/kit/Ring';
import { Skeleton } from '@/components/kit/Skeleton';
import { StatCard } from '@/components/StatCard';
import { activePalette as p } from '@/utils/activePalette';

/** Planche de la refonte (thèmes Clarté et Nuit & Or), sans connexion : /DesignKit ou /DesignKit?palette=premium */
export default function DesignKit() {
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<'all' | 'morning' | 'noon' | 'evening'>('all');
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.background }} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <Enter>
        <DayHero dateLabel="Mardi 15 décembre" completionPercent={13} completedCount={3} totalActions={24} dayRhythm="19 %" globalRhythm="78 %" onPress={() => undefined} />
      </Enter>
      <Enter index={1}><DayStatsRow completed={3} inProgress={1} upcoming={9} late={11} onPress={() => undefined} /></Enter>
      <DayPeriodSelector selected={period} onSelect={setPeriod} periods={[
        { key: 'morning', label: 'Matin', icon: 'sunny-outline', done: 3, total: 15, percent: 20 },
        { key: 'noon', label: 'Midi', icon: 'sunny', done: 0, total: 6, percent: 0 },
        { key: 'evening', label: 'Soir', icon: 'moon-outline', done: 0, total: 3, percent: 0 },
      ]} />
      <Text style={styles.h}>Actions de la journée</Text>
      <LingCard index={0} icon="heart-outline" title="Prière personnelle" meta="05H00 · Tous les jours" status="Réalisée" tone="ok" percent={100} expectedPercent={21} valueLabel="1/1" rhythmDay={{ value: "1/0,2", gap: "Avance 0,8", tone: "ok" }} rhythmGlobal={{ value: "40/38", gap: "Avance 2", tone: "ok" }} onPress={() => undefined} />
      <LingCard index={1} icon="medkit-outline" title="Prendre le traitement" meta="07H00 · Tous les jours" status="En retard" tone="late" percent={0} expectedPercent={29} valueLabel="0/1" rhythmDay={{ value: "0/0,3", gap: "Retard 0,3", tone: "late" }} rhythmGlobal={{ value: "12/20", gap: "Retard 8", tone: "late" }} actionLabel="Déclarer une réalisation" onPress={() => undefined} onAction={() => undefined} />
      <LingCard index={2} icon="flag-outline" title="Contrôle chantier" meta="10H45 · Rythme 3/5 · Avance 2" status="En cours" tone="run" percent={60} expectedPercent={45} valueLabel="3/5" rhythmDay={{ value: "3/2,3", gap: "Avance 0,7", tone: "ok" }} rhythmGlobal={{ value: "18/20", gap: "Retard 2", tone: "late" }} onPress={() => undefined} />
      <DayBalanceCard completed={3} total={24} percent={13} onPress={() => undefined} />
      <Text style={styles.h}>Logo : six dispositions</Text>
      {(['stacked', 'side', 'inline', 'hero', 'light', 'framed'] as LogoVariant[]).map((v) => <View key={v} style={[styles.logoBox, v === 'light' && { backgroundColor: '#FBF3DF' }]}><Logo variant={v} scale={0.8} /></View>)}
      <Text style={styles.h}>Composants</Text>
      <Card><View style={styles.row}><Ring value={78} size={84} caption="global" /><Ring value={19} size={84} color={p.info} caption="jour" /><Ring value={45} size={84} color={p.success} caption="mois" /></View></Card>
      <View style={styles.row}><StatCard label="Réalisées" value="3" accent={p.success} /><StatCard label="En retard" value="11" accent={p.danger} /></View>
      <View style={styles.row}><Pill label="Réalisée" tone="ok" /><Pill label="En cours" tone="run" /><Pill label="À venir" tone="up" /><Pill label="En retard" tone="late" /><Pill label="Fort impact" tone="warn" /></View>
      <Button onPress={() => undefined} size="lg">Exécuter maintenant</Button>
      <Button onPress={() => undefined} variant="secondary">Rendre compte</Button>
      <Button onPress={() => undefined} variant="ghost">Plus d’options</Button>
      <Card><Skeleton height={18} width="60%" /><Skeleton height={12} /><Skeleton height={12} width="80%" /></Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 60, paddingHorizontal: 16 },
  h: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, marginTop: 14 },
  logoBox: { alignItems: 'center', backgroundColor: '#0A1630', borderRadius: 22, padding: 20 },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-around' },
});
