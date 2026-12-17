import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { ModalSheet } from '@/components/kit/ModalSheet';
import { useLingOutcomeModel } from '@/components/useLingOutcome';
import { updateTaskEngagement } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { OUTCOME_META, outcomeFromPercent } from '@/utils/lingOutcome';
import type { Task } from '@/utils/types';

/** Fenêtre du bas : montre le résultat calculé avant de terminer la Ling, puis l'enregistre. */
export function LingClosureSheet({ task, visible, onClose, onDone }: { task: Task; visible: boolean; onClose: () => void; onDone?: (patch: Partial<Task>) => void }) {
  const model = useLingOutcomeModel(visible ? task : null);
  const [busy, setBusy] = useState(false);
  const percent = model?.percent ?? null;
  const meta = percent == null ? undefined : OUTCOME_META[outcomeFromPercent(percent)];
  const confirm = async () => {
    setBusy(true);
    try {
      const patch: Partial<Task> = { engagementState: 'ended', status: 'completed', closedAt: new Date().toISOString(), ...(percent != null ? { outcomePercent: percent } : {}) };
      await updateTaskEngagement(task.id, patch);
      onDone?.(patch);
      onClose();
    } finally { setBusy(false); }
  };
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <View style={styles.body}>
        <Text style={styles.title}>Terminer cette Ling ?</Text>
        {!model ? <ActivityIndicator color={p.primary} /> : (
          <>
            <View style={styles.result}>
              <View style={[styles.dot, { backgroundColor: meta?.color ?? p.textMuted }]}><Ionicons name={meta?.icon ?? 'remove'} size={18} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.resultTitle}>{meta && percent != null ? `${meta.label} · ${percent} %` : 'Sans note chiffrée'}</Text>
                <Text style={styles.sub}>{task.title}</Text>
              </View>
            </View>
            {model.linked.length ? (
              <View>
                <Text style={styles.label}>PRIS EN COMPTE</Text>
                <View style={styles.row}><Text style={styles.rowTitle}>{task.trackingType === 'program' ? 'Séances' : task.title}</Text><Text style={styles.rowValue}>{model.mother ?? '—'} %</Text></View>
                {model.linked.filter((item) => item.target > 0).map((item) => (
                  <View key={item.key} style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{item.title}</Text>
                      <Text style={styles.sub}>{item.fused ? 'Fusionnée · mesurée par la séance' : item.linkedLing ? 'Ling liée · valeur propre' : 'Activité'}</Text>
                    </View>
                    <Text style={styles.rowValue}>{Math.round(item.value / item.target * 100)} %</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
        <Text style={styles.note}>Après la clôture, la Ling passe en « Terminées » et ne reçoit plus d’exécutions. Son résultat reste consultable.</Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={onClose} style={[styles.btn, styles.ghost]}><Text style={styles.ghostText}>Annuler</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy || !model} onPress={confirm} style={[styles.btn, { backgroundColor: p.primary, opacity: busy || !model ? 0.6 : 1 }]}>
            <Text style={[styles.ghostText, { color: p.primaryText }]}>Terminer la Ling</Text>
          </Pressable>
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, padding: 18 },
  title: { color: p.text, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  result: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 12 },
  dot: { alignItems: 'center', borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
  resultTitle: { color: p.text, fontSize: 15, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12 },
  label: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, marginBottom: 4 },
  row: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 8, paddingVertical: 8 },
  rowTitle: { color: p.text, flex: 1, fontSize: 14, fontWeight: '700' },
  rowValue: { color: p.text, fontSize: 14, fontWeight: '800' },
  note: { color: p.textSecondary, fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10 },
  btn: { alignItems: 'center', borderRadius: 12, flex: 1, justifyContent: 'center', minHeight: 46 },
  ghost: { borderColor: p.border, borderWidth: 1 },
  ghostText: { color: p.text, fontSize: 14, fontWeight: '800' },
});
