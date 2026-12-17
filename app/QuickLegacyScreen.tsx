import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/providers/AuthProvider';
import { FocusButton } from '@/components/FocusLayout';
import { readQuickDrafts, readSavedQuickResults } from '@/services/quickExecutionService';
import { activePalette as p } from '@/utils/activePalette';
import { isQuickList, quickTools, type QuickDraft, type QuickTool } from '@/utils/quickExecution';

export default function QuickToolsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [drafts, setDrafts] = useState<QuickDraft[]>([]);
  const [results, setResults] = useState<QuickDraft[]>([]);
  useFocusEffect(useCallback(() => {
    let live = true;
    if (user?.uid) {
      void readQuickDrafts(user.uid).then((rows) => { if (live) setDrafts(rows); }).catch(() => {});
      void readSavedQuickResults(user.uid).then((rows) => { if (live) setResults(rows); }).catch(() => {});
    }
    return () => { live = false; };
  }, [user?.uid]));
  const open = (tool: QuickTool, id?: string) => router.push({
    pathname: isQuickList(tool) ? '/QuickExecutionScreen' : '/QuickDirectScreen', params: { tool, ...(id ? { id } : {}) },
  } as never);

  return <SafeAreaView edges={['top','left','right']} style={styles.root}>
    <View style={styles.header}>
      <FocusButton label="‹ Retour" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/journee' as never)} />
      <Text style={styles.title} accessibilityRole="header">Anciens résultats</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {drafts.some((draft) => !results.some((result) => result.id === draft.id)) ? <><Text style={styles.heading}>Reprendre un brouillon</Text>
        {drafts.filter((draft) => !results.some((result) => result.id === draft.id)).map((draft) => <Pressable key={draft.id} accessibilityRole="button" onPress={() => open(draft.tool, draft.id)} style={styles.card}>
          <Text style={styles.heading}>{draft.follow.title || draft.action?.title || draft.rows[0]?.cells[0] || quickTools[draft.tool].label}</Text>
          <Text style={styles.detail}>{quickTools[draft.tool].label}{draft.rows.length ? ' · '+draft.rows.length+' ligne(s)' : ''}</Text>
        </Pressable>)}
      </> : null}
      {results.length ? <><Text style={styles.heading}>Mes résultats enregistrés</Text>
        {results.map((result) => <Pressable key={result.id} accessibilityRole="button" onPress={() => open(result.tool,result.id)} style={styles.card}>
          <Text style={styles.heading}>{result.follow.title || result.action?.title || result.rows[0]?.cells[0] || quickTools[result.tool].label}</Text>
          <Text style={styles.detail}>{result.date}{result.rows.length ? ' · '+result.rows.length+' ligne(s)' : ''}</Text>
        </Pressable>)}
      </> : null}
      <FocusButton label="Mes engagements · Focus" onPress={() => router.push('/(tabs)/focus' as never)} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  header: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: p.border },
  title: { fontSize: 26, fontWeight: '900', color: p.text, flexShrink: 1 },
  content: { width: '100%', maxWidth: 660, alignSelf: 'center', padding: 14, gap: 12, paddingBottom: 26 },
  section: { gap: 8 },
  heading: { fontSize: 17, fontWeight: '800', color: p.text },
  detail: { fontSize: 14, lineHeight: 20, color: p.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { flexGrow: 1, flexBasis: '46%', minWidth: 0, gap: 6, padding: 12, borderWidth: 1, borderColor: p.border,
    backgroundColor: p.surface, borderRadius: 12 },
});
