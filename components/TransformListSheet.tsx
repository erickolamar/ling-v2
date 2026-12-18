import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { transformListToPointage } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { isRetained, rankOf } from '@/utils/listDeltas';
import type { Execution, Task } from '@/utils/types';

/** Les lignes à reprendre : la dernière liste retenue (une par liste si plusieurs). */
export function pointageLinesOf(task: Task, executions: Execution[]): string[] {
  const done = executions
    .filter((e) => e.status !== 'pending' && isRetained(e) && (e.cashierItems?.length ?? 0) > 0)
    .sort((a, b) => rankOf(b).localeCompare(rankOf(a)));
  const multiple = (task.valueConfig.listeOrganisation ?? (task.valueConfig.listType === 'multiple' ? 'multiple' : 'unique')) === 'multiple';
  const picked = multiple
    ? [...new Map(done.map((e) => [(e.listeTitre ?? e.listTitle ?? e.id).toString(), e])).values()]
    : done.slice(0, 1);
  return picked.flatMap((e) =>
    (e.cashierItems ?? [])
      .filter((it) => !it.parentId)
      .map((it) => (it.rawText?.trim() ? it.rawText.trim() : `${(it.product ?? '').trim()}: ${Number(it.total) || 0}`)),
  );
}

/** Bottom-sheet : nom, ce qui est repris, et ce que devient l'originale. */
export function TransformListSheet({ task, executions, onClose, onDone }: {
  task: Task;
  executions: Execution[];
  onClose: () => void;
  onDone: (created: Task) => void;
}) {
  const lines = useMemo(() => pointageLinesOf(task, executions), [task, executions]);
  const [name, setName] = useState(`${task.title} · pointage`);
  const [archive, setArchive] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const created = await transformListToPointage(task, lines, name, archive);
      onDone(created);
    } catch (error) {
      setBusy(false);
      const msg = error instanceof Error ? error.message : 'Réessayez.';
      if (Platform.OS === 'web') globalThis.alert?.(`Transformation impossible : ${msg}`);
      else Alert.alert('Transformation impossible', msg);
    }
  };
  const confirm = () => {
    if (!archive) { void run(); return; }
    const text = `« ${task.title} » quittera l'accueil, avec ses exécutions et rapports. Elle reste récupérable.`;
    if (Platform.OS === 'web') { if (globalThis.confirm?.(`Archiver ${task.title} ?\n${text}`)) void run(); return; }
    Alert.alert(`Archiver ${task.title} ?`, text, [{ text: 'Annuler', style: 'cancel' }, { text: 'Archiver', onPress: () => void run() }]);
  };

  const unit = task.valueConfig.listeDevise?.trim() ?? '';
  return (
    <Modal animationType="slide" transparent visible onRequestClose={onClose}>
      <View style={st.overlay}>
        <Pressable accessibilityLabel="Fermer" onPress={onClose} style={{ flex: 1 }} />
        <View style={st.sheet}>
          <View style={st.grip} />
          <Text style={st.k}>TRANSFORMER EN CALCUL POINTAGE</Text>
          <View style={st.card}>
            <Text style={st.k}>NOM DE LA NOUVELLE LING</Text>
            <TextInput value={name} onChangeText={setName} style={st.input} placeholderTextColor={p.textMuted} />
          </View>
          <View style={st.card}>
            <Row a="Éléments à pointer" b={`${lines.length} ligne${lines.length > 1 ? 's' : ''}`} />
            <Row a="Période et budget" b="repris" />
            <Row a="Exécutions passées" b="non copiées" />
            {unit ? <Row a="Devise" b={unit} /> : null}
          </View>
          <Text style={[st.k, { marginTop: 12 }]}>QUE FAIRE DE L&apos;ORIGINALE ?</Text>
          <Opt on={!archive} label="Garder les deux" hint="La liste reste intacte : c'est une duplication." onPress={() => setArchive(false)} />
          <Opt on={archive} label="Archiver l&apos;originale" hint="Elle quitte l&apos;accueil, avec ses exécutions et rapports. Récupérable ensuite." onPress={() => setArchive(true)} />
          {!lines.length ? <Text style={[st.hint, { color: p.warning, marginTop: 8 }]}>La liste est vide : ajoutez d&apos;abord une ligne.</Text> : null}
          <View style={st.foot}>
            <Pressable accessibilityRole="button" onPress={onClose} style={st.btn}><Text style={st.btnT}>Annuler</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy || !lines.length || !name.trim()} onPress={confirm} style={[st.btn, st.pr, (busy || !lines.length) && { opacity: 0.5 }]}>
              {busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={[st.btnT, { color: p.primaryText }]}>Créer le Calcul pointage</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Row({ a, b }: { a: string; b: string }) {
  return <View style={st.row}><Text style={st.rowA}>{a}</Text><Text style={st.rowB}>{b}</Text></View>;
}
function Opt({ on, label, hint, onPress }: { on: boolean; label: string; hint: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={[st.opt, on && { borderColor: p.primary, backgroundColor: p.primaryContainer }]}>
      <View style={[st.dot, on && { borderColor: p.primary, backgroundColor: p.primary }]} />
      <View style={{ flex: 1 }}><Text style={st.optT}>{label}</Text><Text style={st.hint}>{hint}</Text></View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(4,7,14,0.55)', flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: p.surface, borderColor: p.border, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, maxHeight: '92%', padding: 14, paddingBottom: 20 },
  grip: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, marginBottom: 10, width: 44 },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  card: { backgroundColor: p.background, borderColor: p.border, borderRadius: 14, borderWidth: 1, marginTop: 8, paddingHorizontal: 12, paddingVertical: 9 },
  input: { color: p.text, fontSize: 16, fontWeight: '800', paddingVertical: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  rowA: { color: p.textMuted, fontSize: 13, fontWeight: '600' },
  rowB: { color: p.text, fontSize: 13, fontWeight: '800' },
  opt: { alignItems: 'flex-start', borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 10, marginTop: 8, padding: 11 },
  dot: { borderColor: p.textMuted, borderRadius: 8, borderWidth: 2, height: 16, marginTop: 2, width: 16 },
  optT: { color: p.text, fontSize: 14, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 12, fontWeight: '600', lineHeight: 16, marginTop: 2 },
  foot: { flexDirection: 'row', gap: 10, paddingTop: 14 },
  btn: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1, flex: 1, height: 44, justifyContent: 'center' },
  pr: { backgroundColor: p.primary, borderColor: p.primary, flex: 1.6 },
  btnT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
});
