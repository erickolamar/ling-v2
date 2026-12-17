import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GroupFollowDashboard } from '@/components/GroupFollowDashboard';
import { LingFicheBody } from '@/components/LingFicheBody';
import { GroupProgramDashboard } from '@/components/GroupProgramDashboard';
import demo from '@/data/demo/demo-3-mois.json';
import { activePalette } from '@/utils/activePalette';
import type { DisciplineLevel } from '@/utils/engagementPlan';
import type { FollowMemberInput } from "@/utils/groupFollow";
import type { Execution, Task } from '@/utils/types';
import type { ProgramFollowInput } from '@/utils/groupProgramFollow';

const FICHE_TASK = { id: 'f', ownerId: 'o', title: 'Lire 40 chapitres', description: '', startDate: '2026-12-01', endDate: '2026-12-20', targetValue: 40, reminders: [], subGoals: [], reporting: { frequency: 'Hebdo', notes: '' }, trackingType: 'counter', valueConfig: {}, status: 'active', createdAt: '' } as unknown as Task;
const FICHE_EXECS = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09', '2026-12-10', '2026-12-13'].map((date, i) => ({ id: `e${i}`, taskId: 'f', ownerId: 'o', date, value: 2, status: 'done', trackingType: 'counter', reportStatus: i < 4 ? 'sent' : 'awaiting' })) as unknown as Execution[];

/** Écran de test hors ligne : données simulées sur 3 mois, sans Firebase. Route : /GroupFollowDemo */
export default function GroupFollowDemo() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'pages' | 'program' | 'fiche'>('pages');
  const [level, setLevel] = useState<DisciplineLevel>('vigilant');
  const { pages, program } = demo as unknown as { pages: typeof demo.pages; program: ProgramFollowInput & { title: string } };
  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.bar}>
        {(['pages', 'program', 'fiche'] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[styles.chip, tab === t && styles.on]}>
            <Text style={[styles.text, tab === t && styles.textOn]}>{t === 'pages' ? 'Ling suivie' : t === 'program' ? 'Programme' : 'Fiche'}</Text>
          </Pressable>
        ))}
        {tab === 'pages' ? (
          <Pressable accessibilityLabel="Changer le niveau de suivi" onPress={() => setLevel(level === 'libre' ? 'vigilant' : level === 'vigilant' ? 'rigoureux' : 'libre')} style={styles.chip}>
            <Text style={styles.text}>Niveau : {level[0].toUpperCase() + level.slice(1)} ↻</Text>
          </Pressable>
        ) : null}
      </View>
      {tab === 'fiche' ? (
        <ScrollView contentContainerStyle={{ padding: 12 }}>
          <LingFicheBody task={FICHE_TASK} executions={FICHE_EXECS} unit="chapitres" paramRows={[{ label: 'Objectif', value: '40 chapitres' }, { label: 'Période', value: '1 → 20 déc.' }]} onExecute={() => {}} onReport={() => {}} onAdjust={() => {}} onEditParams={() => {}} onOpenReports={() => {}} onOpenExecution={() => {}} more={[{ icon: 'copy-outline', label: 'Dupliquer cette Ling', onPress: () => {} }]} />
        </ScrollView>
      ) : tab === 'pages' ? (
        <GroupFollowDashboard
          title={pages.title}
          subtitle={pages.group.name}
          unit={pages.unit}
          level={level}
          data={{ members: pages.members as unknown as FollowMemberInput[], start: pages.start, end: pages.end, today: pages.today, objective: pages.objective }}
          onBack={() => router.back()}
        />
      ) : (
        <GroupProgramDashboard title={program.title} subtitle="Données simulées" data={program} onBack={() => router.back()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  bar: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 4 },
  chip: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 20, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 11 },
  on: { backgroundColor: activePalette.primary, borderColor: activePalette.primary },
  text: { color: activePalette.textMuted, fontSize: 13, fontWeight: '700' },
  textOn: { color: activePalette.primaryText },
});
