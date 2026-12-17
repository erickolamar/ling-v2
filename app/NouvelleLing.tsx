import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { QuickSmartInput } from '@/components/intelligence/QuickSmartInput';
import { activePalette as p } from '@/utils/activePalette';
import { logAppError } from '@/utils/logger';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import type { Execution, Task } from '@/utils/types';

/** « Nouvelle Ling » : la même fenêtre intelligente que le bouton « + » (phrase → Ling a compris → créer). */
export default function NouvelleLing() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  useEffect(() => {
    const offs = [
      subscribeTasks(setTasks, (e) => logAppError('NouvelleLing.tasks', e)),
      subscribeAllExecutions(setExecutions, (e) => logAppError('NouvelleLing.executions', e)),
    ];
    return () => offs.forEach((off) => off?.());
  }, []);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/accueil' as never));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
      <Pressable accessibilityLabel="Fermer" style={styles.backdrop} onPress={close} />
      <View style={styles.sheet}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>Nouvelle Ling</Text>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={8}><Text style={styles.close}>Fermer</Text></Pressable>
        </View>
        <QuickSmartInput tasks={tasks} executions={executions} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: p.background },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,33,61,0.5)' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 14, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: p.text, fontSize: 16, fontWeight: '800' },
  close: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
});
