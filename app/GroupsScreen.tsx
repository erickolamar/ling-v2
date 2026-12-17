import { Ionicons } from '@expo/vector-icons';
import { DateInput } from '@/components/kit/DateTimeInput';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { inviteGroupMember, saveGroup, subscribeGroups } from '@/services/groupsService';
import { activePalette } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import type { Group, GroupMode } from '@/utils/types';

const MODES: { value: GroupMode; label: string; hint: string }[] = [
  { value: 'shared_ling', label: 'Ling partagée', hint: 'Même Ling, historiques individuels' },
  { value: 'collaborative', label: 'Collaborative', hint: 'Chacun ses Ling, lecture commune' },
  { value: 'supervision', label: 'Supervision', hint: 'Inviter et suivre les rapports' },
  { value: 'collective', label: 'Contribution', hint: 'Un objectif commun' },
];

export default function GroupsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { smartCreate, smartName, smartTarget, smartDurationDays } = useLocalSearchParams<{ smartCreate?: string; smartName?: string; smartTarget?: string; smartDurationDays?: string }>();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<GroupMode>('shared_ling');
  const [groupTarget, setGroupTarget] = useState('');
  const [memberEmails, setMemberEmails] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!smartCreate) return;
    setCreateOpen(true);
    if (smartName) setName(smartName);
    if (smartTarget) {
      setGroupTarget(smartTarget);
      setDescription((current) => current || `Objectif collectif : ${smartTarget}`);
    }
    const days = Math.max(1, Number(smartDurationDays) || 30);
    setEndDate(addDays(todayKey(), days - 1));
  }, [smartCreate, smartDurationDays, smartName, smartTarget]);

  useEffect(() => {
    const stop = subscribeGroups(
      (rows) => {
        setGroups(rows);
        setLoading(false);
      },
      (serviceError) => {
        setError(serviceError.message);
        setLoading(false);
      },
    );
    return stop;
  }, []);

  const create = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const group = await saveGroup({
        name,
        description,
        mode,
        startDate,
        endDate,
        groupTarget: Number(groupTarget) > 0 ? Number(groupTarget) : undefined,
      });
      const emails = Array.from(new Set(memberEmails.split(/[,;\n]/).map((email) => email.trim().toLowerCase()).filter((email) => email.includes('@'))));
      for (const email of emails) {
        await inviteGroupMember({ groupId: group.id, email, role: 'member' }).catch(() => undefined);
      }
      setCreateOpen(false);
      setName('');
      setMemberEmails('');
      setDescription('');
      router.push({ pathname: '/GroupDetailScreen', params: { groupId: group.id } });
    } catch (serviceError) {
      Alert.alert(
        'Création impossible',
        serviceError instanceof Error ? serviceError.message : 'Réessayez.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Mes groupes</Text>
        <Pressable onPress={() => setCreateOpen(true)} style={styles.addButton}>
          <Ionicons name="add" size={21} color={activePalette.primaryText} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>SUPERVISION</Text>
          <Text style={styles.heroValue}>{groups.length}</Text>
          <Text style={styles.heroLabel}>groupe{groups.length > 1 ? 's' : ''}</Text>
          <Text style={styles.heroHint}>
            Créez un groupe, invitez des membres, définissez les règles et suivez les rapports.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={activePalette.primary} style={{ marginTop: 24 }} />
        ) : error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : groups.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="people-outline" size={30} color={activePalette.primary} />
            <Text style={styles.emptyTitle}>Aucun groupe</Text>
            <Text style={styles.emptyText}>
              Un groupe relie un superviseur, des membres, une ou plusieurs Ling et des obligations de reporting.
            </Text>
            <Pressable onPress={() => setCreateOpen(true)} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Créer un groupe</Text>
            </Pressable>
          </View>
        ) : (
          groups.map((group) => (
            <Pressable
              key={group.id}
              onPress={() =>
                router.push({ pathname: '/GroupDetailScreen', params: { groupId: group.id } })
              }
              style={styles.card}
            >
              <View style={styles.cardIcon}>
                <Ionicons name="people-outline" size={20} color={activePalette.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{group.name}</Text>
                <Text style={styles.cardMeta}>
                  {group.membersCount} membre{group.membersCount > 1 ? 's' : ''} ·{' '}
                  {MODES.find((item) => item.value === group.mode)?.label ?? 'Groupe'}
                </Text>
                <Text style={styles.cardDates}>
                  {formatHumanDate(group.startDate)} → {formatHumanDate(group.endDate)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color={activePalette.textMuted} />
            </Pressable>
          ))
        )}
      </ScrollView>

      <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setCreateOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Nouveau groupe</Text>
            <Text style={styles.fieldLabel}>Nom</Text>
            <TextInput value={name} onChangeText={setName} placeholder="Club de lecture" placeholderTextColor={activePalette.textMuted} style={styles.input} />
            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput value={description} onChangeText={setDescription} placeholder="Objectif du groupe" placeholderTextColor={activePalette.textMuted} multiline style={[styles.input, { minHeight: 56, textAlignVertical: 'top' }]} />
            <Text style={styles.fieldLabel}>Mode</Text>
            <View style={styles.modeGrid}>
              {MODES.map((item) => (
                <Pressable key={item.value} onPress={() => setMode(item.value)} style={[styles.modeCard, mode === item.value && styles.modeCardActive]}>
                  <Text style={[styles.modeLabel, mode === item.value && { color: activePalette.primary }]}>{item.label}</Text>
                  <Text style={styles.modeHint}>{item.hint}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Objectif collectif</Text>
            <TextInput
              value={groupTarget}
              onChangeText={setGroupTarget}
              placeholder="Ex. 30"
              placeholderTextColor={activePalette.textMuted}
              keyboardType="numeric"
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Membres à inviter</Text>
            <TextInput
              value={memberEmails}
              onChangeText={setMemberEmails}
              placeholder="email1@exemple.com, email2@exemple.com"
              placeholderTextColor={activePalette.textMuted}
              autoCapitalize="none"
              style={styles.input}
            />
            <View style={styles.dateRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Début</Text>
                <DateInput value={startDate} onChangeText={setStartDate} placeholderTextColor={activePalette.textMuted} style={styles.input} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Fin</Text>
                <DateInput value={endDate} onChangeText={setEndDate} placeholderTextColor={activePalette.textMuted} style={styles.input} />
              </View>
            </View>
            <Pressable onPress={create} disabled={saving || !name.trim()} style={[styles.primaryButton, (saving || !name.trim()) && { opacity: 0.5 }]}>
              {saving ? <ActivityIndicator color={activePalette.primaryText} /> : <Text style={styles.primaryButtonText}>Créer le groupe</Text>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, flex: 1, fontSize: 19, fontWeight: '800' },
  addButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 999, height: 38, justifyContent: 'center', width: 38 },
  content: { gap: 9, paddingHorizontal: 16, paddingTop: 6 },
  hero: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 18, borderWidth: 1, padding: 16 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  heroValue: { color: activePalette.text, fontSize: 44, fontWeight: '900', marginTop: 4 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 8 },
  card: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 13 },
  cardIcon: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 44, justifyContent: 'center', width: 44 },
  cardTitle: { color: activePalette.text, fontSize: 15, fontWeight: '800' },
  cardMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  cardDates: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  empty: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, gap: 8, padding: 22 },
  emptyTitle: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  emptyText: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  primaryButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, minHeight: 48, justifyContent: 'center', marginTop: 4, paddingHorizontal: 18 },
  primaryButtonText: { color: activePalette.primaryText, fontSize: 13, fontWeight: '800' },
  errorText: { color: activePalette.danger, fontSize: 12, marginTop: 20 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '92%', padding: 16, paddingTop: 10 },
  sheetHandle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  sheetTitle: { color: activePalette.text, fontSize: 21, fontWeight: '800', marginBottom: 4 },
  fieldLabel: { color: activePalette.textSecondary, fontSize: 12, marginBottom: 4, marginTop: 9 },
  input: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, color: activePalette.text, minHeight: 60, paddingHorizontal: 11, paddingVertical: 8, fontSize: 20, fontWeight: '700', },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  modeCard: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, gap: 2, padding: 9, width: '48%' },
  modeCardActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  modeLabel: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  modeHint: { color: activePalette.textMuted, fontSize: 12 },
  dateRow: { flexDirection: 'row', gap: 8 },
});
