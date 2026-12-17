import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { FocusButton } from '@/components/FocusLayout';
import { activePalette as p } from '@/utils/activePalette';
import { recognizeChecklistPhoto } from '@/utils/checklistOcr';
import { parseChecklistImport, readPointageItems, writePointageItems } from '@/utils/pointageChecklist';

import { cardLook } from '@/components/kit/elevation';
type Props = {
  value: string;
  onChange: (value: string) => void | Promise<void>;
  onCountChange?: (count: number) => void;
};

export function PointageItemsEditor({ value, onChange, onCountChange }: Props) {
  const items = readPointageItems(value);
  const [draft, setDraft] = useState('');
  const [editIndex, setEditIndex] = useState<number>();
  const [edit, setEdit] = useState('');
  const [preview, setPreview] = useState<string>();
  const [uncertain, setUncertain] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const active = useRef(true);
  const detected = parseChecklistImport(preview ?? '');
  const duplicate = detected.some((line, index) => items.includes(line) || detected.indexOf(line) < index);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function commit(next: string[]) {
    if (lock.current) return false;
    if (new Set(next).size !== next.length) {
      setMessage('Deux libellés sont identiques. Précisez l’un des deux pour distinguer leurs réponses.');
      return false;
    }
    lock.current = true;
    setSaving(true);
    setMessage('');
    try {
      await onChange(writePointageItems(next));
      onCountChange?.(next.filter((item) => !item.startsWith('§ ')).length);
      return true;
    } catch {
      if (active.current) setMessage('Modification impossible. Réessayez.');
      return false;
    } finally {
      lock.current = false;
      if (active.current) setSaving(false);
    }
  }

  async function add() {
    const value = draft.trim();
    if (value && await commit([...items, value])) setDraft('');
  }

  function image(camera: boolean) {
    if (Platform.OS !== 'web' || reading) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none';
    input.accept = 'image/*';
    if (camera) input.setAttribute('capture', 'environment');
    input.onchange = async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      setReading(true);
      setMessage('');
      setUncertain([]);
      try {
        const result = await recognizeChecklistPhoto(file);
        if (!active.current) return;
        setPreview(parseChecklistImport(result.text).join('\n'));
        setUncertain(result.uncertain);
        if (!result.text) setMessage('Aucune ligne lisible. Vous pouvez la saisir dans l’aperçu.');
      } catch {
        if (!active.current) return;
        setPreview('');
        setMessage('La photo n’a pas pu être lue. Saisissez les lignes ou essayez une autre photo.');
      } finally {
        if (active.current) setReading(false);
      }
    };
    input.addEventListener('cancel', () => input.remove(), { once: true });
    document.body.appendChild(input);
    input.click();
  }

  function move(index: number, to: number) {
    const next = [...items];
    [next[index], next[to]] = [next[to], next[index]];
    void commit(next).then((saved) => { if (saved) setEditIndex(to); });
  }

  return <View style={styles.card}>
    <Text style={styles.title}>Liste à suivre</Text>
    <Text style={styles.hint}>Un point par ligne. Entrée ajoute le point et prépare la ligne suivante.</Text>
    {items.map((item, index) => <View key={item} style={styles.item}>
      {editIndex === index ? <>
        <TextInput accessibilityLabel="Modifier le libellé" style={styles.input} value={edit} onChangeText={setEdit} />
        <FocusButton label="Enregistrer le libellé" disabled={saving || !edit.trim()} onPress={async () => {
          if (await commit(items.map((line, i) => i === index ? edit.trim() : line))) setEditIndex(undefined);
        }} />
        <View style={styles.actions}>
          {index > 0 ? <FocusButton label="Monter" disabled={saving} onPress={() => move(index, index - 1)} /> : null}
          {index < items.length - 1 ? <FocusButton label="Descendre" disabled={saving} onPress={() => move(index, index + 1)} /> : null}
          <FocusButton label="Dupliquer" disabled={saving} onPress={() => {
            let copy = item + ' (copie)';
            let suffix = 2;
            while (items.includes(copy)) { copy = item + ' (copie ' + suffix + ')'; suffix += 1; }
            void commit([...items.slice(0, index + 1), copy, ...items.slice(index + 1)]);
          }} />
          <FocusButton label="Archiver" disabled={saving} onPress={async () => {
            if (await commit(items.filter((_, i) => index !== i))) setEditIndex(undefined);
          }} />
          <FocusButton label="Fermer" onPress={() => setEditIndex(undefined)} />
        </View>
      </> : <Pressable accessibilityRole="button" accessibilityLabel={'Modifier ' + item.replace(/^§ /, '')}
        onPress={() => { setEditIndex(index); setEdit(item); }} style={styles.line}>
        <Text style={item.startsWith('§ ') ? styles.title : styles.text}>{item.replace(/^§ /, '')}</Text>
      </Pressable>}
    </View>)}
    <TextInput style={styles.input} value={draft} onChangeText={setDraft} onSubmitEditing={() => void add()}
      submitBehavior="submit" placeholder="Ajouter un point, puis Entrée" placeholderTextColor={p.textMuted} />
    <View style={styles.actions}>
      <FocusButton label="Ajouter le point" disabled={saving || !draft.trim()} onPress={() => void add()} />
      {draft.trim() ? <FocusButton label="Ajouter comme titre de groupe" disabled={saving} onPress={async () => {
        if (await commit([...items, '§ ' + draft.trim()])) setDraft('');
      }} /> : null}
    </View>
    <View style={styles.actions}>
      <FocusButton label="Coller une liste" onPress={() => { setUncertain([]); setMessage(''); setPreview(''); }} />
      {Platform.OS === 'web' ? <>
        <FocusButton label="Importer une image" disabled={reading} onPress={() => image(false)} />
        <FocusButton label="Prendre une photo" disabled={reading} onPress={() => image(true)} />
      </> : null}
    </View>
    {reading ? <Text accessibilityLiveRegion="polite" style={styles.hint}>Lecture de la photo…</Text> : null}
    {message ? <Text accessibilityRole="alert" style={styles.hint}>{message}</Text> : null}
    {preview !== undefined ? <View style={styles.item}>
      <Text style={styles.title}>{detected.length} point{detected.length === 1 ? '' : 's'} détecté{detected.length === 1 ? '' : 's'}</Text>
      {uncertain.length ? <Text style={styles.hint}>À vérifier dans l’aperçu · {uncertain.join(' / ')}</Text> : null}
      {duplicate ? <Text style={styles.hint}>Doublon repéré. Vérifiez ou renommez la ligne avant l’insertion.</Text> : null}
      <TextInput accessibilityLabel="Aperçu des lignes à ajouter" style={[styles.input, styles.preview]} multiline
        placeholder="Collez ou corrigez une ligne par point…" placeholderTextColor={p.textMuted} value={preview} onChangeText={setPreview} />
      <View style={styles.actions}>
        <FocusButton label="Annuler l’import" onPress={() => { setPreview(undefined); setUncertain([]); setMessage(''); }} />
        <FocusButton primary label="Insérer les points" disabled={saving || !detected.length || duplicate} onPress={async () => {
          if (await commit([...items, ...detected])) { setPreview(undefined); setUncertain([]); }
        }} />
      </View>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 9, padding: 10, ...cardLook(1) },
  title: { color: p.primary, fontSize: 15, fontWeight: '800' },
  hint: { color: p.textSecondary, fontSize: 14, lineHeight: 19 },
  text: { color: p.text, fontSize: 15, lineHeight: 20 },
  line: { minHeight: 44, justifyContent: 'center' },
  item: { backgroundColor: p.surfaceSecondary, borderRadius: 8, gap: 7, paddingHorizontal: 8, paddingVertical: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { minHeight: 60, paddingHorizontal: 10, color: p.text, backgroundColor: p.background, fontSize: 20, borderRadius: 8, fontWeight: '700', },
  preview: { minHeight: 95, paddingVertical: 7, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
});
