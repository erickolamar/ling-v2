import { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { activePalette as p } from '@/utils/activePalette';
import { QUICK_LING_TYPES, type QuickLingType } from '@/utils/quickLing';
import type { Task } from '@/utils/types';

type Props = {
  visible: boolean;
  /** Ling pouvant être ajoutés (déjà filtrés). */
  candidates: Task[];
  onClose: () => void;
  onPickExisting: (task: Task) => void;
  onCreate: (title: string, type: QuickLingType) => Promise<void>;
};

/** « Ajouter un Ling » : un Ling existant, ou en créer un en indiquant seulement un nom et un type d'action. */
export function AddLingSheet({ visible, candidates, onClose, onPickExisting, onCreate }: Props) {
  const [tab, setTab] = useState<'new' | 'existing'>('new');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<QuickLingType>('counter');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const shown = useMemo(() => candidates.filter((t) => t.title.toLowerCase().includes(query.trim().toLowerCase())), [candidates, query]);

  const create = async () => {
    if (!title.trim()) { setError('Donnez un nom à ce Ling.'); return; }
    setBusy(true); setError(null);
    try { await onCreate(title, type); setTitle(''); } catch (e) { setError(e instanceof Error ? e.message : 'Création impossible.'); } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
        <View style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.title}>Ajouter un Ling</Text>
          <Text style={s.sub}>Pour cette exécution, ou pour toujours : vous choisirez à la fin.</Text>
          <View accessibilityRole="tablist" style={s.tabs}>
            {([['new', 'Créer un Ling'], ['existing', 'Un Ling existant']] as const).map(([id, label]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={[s.tab, tab === id && s.tabOn]}>
                <Text style={[s.tabText, tab === id && { color: p.primaryText }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {tab === 'new' ? (
            <View style={{ gap: 8 }}>
              <Text style={s.label}>Nom</Text>
              <TextInput effect="trait" accessibilityLabel="Nom du Ling" value={title} onChangeText={setTitle} placeholder="ex. Abdos" placeholderTextColor={p.textMuted} style={s.input} />
              <Text style={s.label}>Type d’action</Text>
              <View style={s.chips}>
                {QUICK_LING_TYPES.map((item) => (
                  <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: type === item.id }} onPress={() => setType(item.id)} style={[s.chip, type === item.id && s.chipOn]}>
                    <Text style={[s.chipText, type === item.id && { color: p.primary }]}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
              {error ? <Text style={s.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void create()} style={[s.cta, busy && { opacity: 0.5 }]}>
                {busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={s.ctaText}>Créer et ajouter</Text>}
              </Pressable>
              <Text style={s.hint}>Aucun réglage demandé : le Ling reçoit des valeurs simples, modifiables ensuite.</Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <TextInput effect="trait" accessibilityLabel="Rechercher un Ling" value={query} onChangeText={setQuery} placeholder="Rechercher" placeholderTextColor={p.textMuted} style={s.input} />
              <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 6 }}>
                {shown.length ? shown.map((t) => (
                  <Pressable key={t.id} accessibilityRole="button" onPress={() => onPickExisting(t)} style={s.row}>
                    <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={s.rowT}>{t.title}</Text><Text style={s.sub}>{t.trackingType}</Text></View>
                    <Text style={s.add}>Ajouter</Text>
                  </Pressable>
                )) : <Text style={s.sub}>Aucun Ling disponible.</Text>}
              </ScrollView>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(7,13,26,0.45)', bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: 8, maxHeight: '88%', padding: 16, paddingBottom: 24 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, width: 40 },
  title: { color: p.text, fontSize: 19, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12.5 },
  tabs: { backgroundColor: p.surfaceSecondary, borderRadius: 14, flexDirection: 'row', gap: 4, padding: 4 },
  tab: { alignItems: 'center', borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 40 },
  tabOn: { backgroundColor: p.primary },
  tabText: { color: p.textMuted, fontSize: 13.5, fontWeight: '800' },
  label: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1.5, color: p.text, fontSize: 16, fontWeight: '600', minHeight: 50, paddingHorizontal: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderColor: p.border, borderRadius: 14, borderWidth: 1.5, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  chipOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  chipText: { color: p.text, fontSize: 13.5, fontWeight: '700' },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, justifyContent: 'center', minHeight: 52 },
  ctaText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 12 },
  error: { color: p.danger, fontSize: 13, fontWeight: '700' },
  row: { alignItems: 'center', borderColor: p.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 56, padding: 11 },
  rowT: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  add: { color: p.primary, fontSize: 13, fontWeight: '800' },
});
