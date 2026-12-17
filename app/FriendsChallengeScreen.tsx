import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { activePalette } from '@/utils/activePalette';

type Player = {
  id: string;
  name: string;
  color: string;
  value: number;
};

type Challenge = {
  id: string;
  title: string;
  target: number;
  unit: string;
  players: Player[];
  createdAt: string;
};

const STORAGE_KEY = '@ling/friends-challenge-v1';
const COLORS = ['#F4C542', '#55B7FF', '#B58CFF', '#5DE39A', '#FF9B72', '#FF7FA8'];
const MAX_PLAYERS = 4;

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function makePlayer(name: string, index: number): Player {
  return {
    id: `player-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    color: COLORS[index % COLORS.length],
    value: 0,
  };
}

export default function FriendsChallengeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [editPlayer, setEditPlayer] = useState<Player | null>(null);
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);
  const [nameDraft, setNameDraft] = useState('');
  const [editName, setEditName] = useState('');
  const [targetDraft, setTargetDraft] = useState('10');
  const [unitDraft, setUnitDraft] = useState('points');
  const [titleDraft, setTitleDraft] = useState('Défi entre amis');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Challenge;
        if (parsed?.players?.length) setChallenge(parsed);
      })
      .catch(() => undefined)
      .finally(() => setHydrated(true));
  }, []);

  const persist = (next: Challenge | null) => {
    setChallenge(next);
    if (next) void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
    else void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  };

  const ranked = useMemo(
    () => (challenge ? [...challenge.players].sort((left, right) => right.value - left.value) : []),
    [challenge],
  );

  const openSetup = () => {
    setDraftPlayers(challenge?.players ?? []);
    setNameDraft('');
    setPlayersOpen(true);
  };

  const addPlayer = () => {
    const name = nameDraft.trim();
    if (!name) return;
    if (draftPlayers.length >= MAX_PLAYERS) {
      Alert.alert('Défi entre amis', `Le défi est limité à ${MAX_PLAYERS} joueurs sur cet appareil.`);
      return;
    }
    if (draftPlayers.some((player) => player.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Défi entre amis', 'Ce joueur est déjà dans le défi.');
      return;
    }
    setDraftPlayers((current) => [...current, makePlayer(name, current.length)]);
    setNameDraft('');
  };

  const launch = () => {
    if (draftPlayers.length < 2) {
      Alert.alert('Défi entre amis', 'Ajoutez au moins deux joueurs sur cet appareil.');
      return;
    }
    setPlayersOpen(false);
    setSetupOpen(true);
  };

  const start = () => {
    const target = Math.max(1, Number(targetDraft) || 1);
    const next: Challenge = {
      id: `challenge-${Date.now()}`,
      title: titleDraft.trim() || 'Défi entre amis',
      target,
      unit: unitDraft.trim() || 'points',
      players: draftPlayers.map((player) => ({ ...player, value: 0 })),
      createdAt: new Date().toISOString(),
    };
    persist(next);
    setSetupOpen(false);
  };

  const adjust = (playerId: string, delta: number) => {
    if (!challenge) return;
    const next = {
      ...challenge,
      players: challenge.players.map((player) =>
        player.id === playerId ? { ...player, value: Math.max(0, player.value + delta) } : player,
      ),
    };
    persist(next);
  };

  const renamePlayer = () => {
    if (!editPlayer) return;
    const name = editName.trim();
    if (!name) return;
    setDraftPlayers((current) => current.map((player) => (player.id === editPlayer.id ? { ...player, name } : player)));
    setEditPlayer(null);
  };

  if (!hydrated) {
    return (
      <View style={styles.center}>
        <Ionicons name="people-outline" size={26} color={activePalette.primary} />
        <Text style={styles.loadingText}>Chargement du défi…</Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Défi entre amis</Text>
          <Text style={styles.headerSubtitle}>Plusieurs personnes, un seul téléphone</Text>
        </View>
        <Pressable onPress={openSetup} style={styles.headerButton}>
          <Ionicons name="people-outline" size={20} color={activePalette.text} />
        </Pressable>
      </View>

      {!challenge ? (
        <ScrollView contentContainerStyle={styles.emptyContent} showsVerticalScrollIndicator={false}>
          <View style={styles.emptyIcon}>
            <Ionicons name="trophy-outline" size={34} color={activePalette.primary} />
          </View>
          <Text style={styles.emptyTitle}>Créez votre défi</Text>
          <Text style={styles.emptyText}>
            Ajoutez les joueurs sur cet appareil, choisissez un objectif, puis suivez la valeur de chacun sans créer de compte.
          </Text>
          <Pressable onPress={openSetup} style={styles.primary}>
            <Ionicons name="people-outline" size={17} color={activePalette.background} />
            <Text style={styles.primaryText}>Ajouter les joueurs</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <>
          <View style={styles.hero}>
            <View style={styles.heroIcon}><Ionicons name="trophy-outline" size={22} color={activePalette.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>{challenge.title}</Text>
              <Text style={styles.heroMeta}>Objectif : {challenge.target} {challenge.unit} · {challenge.players.length} joueurs</Text>
            </View>
            <Pressable onPress={openSetup} style={styles.heroEdit}><Ionicons name="create-outline" size={15} color={activePalette.text} /></Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionTitle}>Classement</Text>
            {ranked.map((player, index) => {
              const percent = Math.min(100, Math.round((player.value / challenge.target) * 100));
              return (
                <View key={player.id} style={styles.playerCard}>
                  <View style={[styles.rank, index === 0 && styles.rankFirst]}><Text style={styles.rankText}>{index + 1}</Text></View>
                  <View style={[styles.avatar, { backgroundColor: player.color }]}>
                    <Text style={styles.avatarText}>{initials(player.name)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.playerName} numberOfLines={1}>{player.name}</Text>
                    <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percent}%`, backgroundColor: player.color }]} /></View>
                    <Text style={styles.playerMeta}>{player.value} / {challenge.target} {challenge.unit}</Text>
                  </View>
                  <View style={styles.adjust}>
                    <Pressable onPress={() => adjust(player.id, -1)} style={styles.minus}><Ionicons name="remove" size={14} color={activePalette.text} /></Pressable>
                    <Pressable onPress={() => adjust(player.id, 1)} style={styles.plus}><Ionicons name="add" size={15} color={activePalette.background} /></Pressable>
                  </View>
                </View>
              );
            })}
            <Pressable onPress={openSetup} style={styles.secondary}>
              <Ionicons name="people-outline" size={15} color={activePalette.text} />
              <Text style={styles.secondaryText}>Modifier les joueurs</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert('Nouveau défi', 'Recommencer remet les valeurs des joueurs à zéro.', [
                  { text: 'Annuler', style: 'cancel' },
                  { text: 'Recommencer', style: 'destructive', onPress: () => persist({ ...challenge, players: challenge.players.map((player) => ({ ...player, value: 0 })) }) },
                ])
              }
              style={styles.reset}
            >
              <Text style={styles.resetText}>Remettre le défi à zéro</Text>
            </Pressable>
          </ScrollView>
        </>
      )}

      <Modal visible={playersOpen} transparent animationType="slide" onRequestClose={() => setPlayersOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setPlayersOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Défi entre amis</Text>
                <Text style={styles.sheetSubtitle}>Ajoutez les joueurs sur cet appareil. Entrez le nom ici.</Text>
              </View>
              <Pressable onPress={() => setPlayersOpen(false)} style={styles.close}><Ionicons name="close" size={18} color={activePalette.text} /></Pressable>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                onSubmitEditing={addPlayer}
                placeholder="Nom du joueur"
                placeholderTextColor={activePalette.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
              <Pressable onPress={addPlayer} style={styles.addButton}><Text style={styles.addText}>Ajouter</Text></Pressable>
            </View>
            <Text style={styles.count}>{draftPlayers.length} / {MAX_PLAYERS} joueurs · 2 minimum</Text>
            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              {draftPlayers.map((player) => (
                <Pressable
                  key={player.id}
                  onPress={() => {
                    setEditPlayer(player);
                    setEditName(player.name);
                  }}
                  style={styles.playerRow}
                >
                  <View style={[styles.smallAvatar, { backgroundColor: player.color }]}><Text style={styles.smallAvatarText}>{initials(player.name)}</Text></View>
                  <Text style={styles.playerRowName}>{player.name}</Text>
                  <Ionicons name="chevron-forward" size={15} color={activePalette.textMuted} />
                </Pressable>
              ))}
            </ScrollView>
            <Pressable onPress={launch} disabled={draftPlayers.length < 2} style={[styles.primary, draftPlayers.length < 2 && { opacity: 0.4 }]}>
              <Ionicons name="play" size={16} color={activePalette.background} />
              <Text style={styles.primaryText}>Lancer le défi</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(editPlayer)} transparent animationType="fade" onRequestClose={() => setEditPlayer(null)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setEditPlayer(null)} />
          <View style={styles.editSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Fiche du challenger</Text>
              <Pressable onPress={() => setEditPlayer(null)} style={styles.close}><Ionicons name="close" size={18} color={activePalette.text} /></Pressable>
            </View>
            <View style={[styles.editAvatar, { backgroundColor: editPlayer?.color ?? activePalette.primary }]}>
              <Text style={styles.editAvatarText}>{initials(editName)}</Text>
            </View>
            <Text style={styles.fieldLabel}>Nom du challenger</Text>
            <TextInput value={editName} onChangeText={setEditName} style={styles.input} placeholder="Nom" placeholderTextColor={activePalette.textMuted} />
            <Text style={styles.fieldLabel}>Couleur</Text>
            <View style={styles.colorRow}>
              {COLORS.map((color) => (
                <Pressable
                  key={color}
                  onPress={() => setEditPlayer((current) => current ? { ...current, color } : current)}
                  style={[styles.colorDot, { backgroundColor: color }, editPlayer?.color === color && styles.colorDotActive]}
                />
              ))}
            </View>
            <Pressable
              onPress={() => {
                if (!editPlayer) return;
                setDraftPlayers((current) => current.map((player) => player.id === editPlayer.id ? { ...editPlayer, name: editName.trim() || player.name } : player));
                setEditPlayer(null);
              }}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>Enregistrer</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (!editPlayer) return;
                setDraftPlayers((current) => current.filter((player) => player.id !== editPlayer.id));
                setEditPlayer(null);
              }}
              style={styles.danger}
            >
              <Text style={styles.dangerText}>Retirer le joueur</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={setupOpen} transparent animationType="slide" onRequestClose={() => setSetupOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setSetupOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Lancer le défi</Text>
            <Text style={styles.sheetSubtitle}>Un objectif commun, des valeurs suivies joueur par joueur.</Text>
            <Text style={styles.fieldLabel}>Nom du défi</Text>
            <TextInput value={titleDraft} onChangeText={setTitleDraft} style={styles.input} placeholder="Défi entre amis" placeholderTextColor={activePalette.textMuted} />
            <View style={styles.setupRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Objectif</Text>
                <TextInput value={targetDraft} onChangeText={setTargetDraft} keyboardType="numeric" style={styles.input} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Unité</Text>
                <TextInput value={unitDraft} onChangeText={setUnitDraft} style={styles.input} placeholder="minutes" placeholderTextColor={activePalette.textMuted} />
              </View>
            </View>
            <Pressable onPress={start} style={styles.primary}>
              <Ionicons name="trophy-outline" size={16} color={activePalette.background} />
              <Text style={styles.primaryText}>Démarrer le défi</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, gap: 8, justifyContent: 'center' },
  loadingText: { color: activePalette.textMuted, fontSize: 12 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingBottom: 8, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 19, fontWeight: '900' },
  headerSubtitle: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  emptyContent: { alignItems: 'center', flexGrow: 1, gap: 10, justifyContent: 'center', padding: 30 },
  emptyIcon: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 74, justifyContent: 'center', width: 74 },
  emptyTitle: { color: activePalette.text, fontSize: 22, fontWeight: '900', marginTop: 5 },
  emptyText: { color: activePalette.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  primary: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 11, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center', marginTop: 8, paddingHorizontal: 16 },
  primaryText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  hero: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 9, margin: 12, padding: 12 },
  heroIcon: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 42, justifyContent: 'center', width: 42 },
  heroTitle: { color: activePalette.text, fontSize: 16, fontWeight: '900' },
  heroMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 2 },
  heroEdit: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 30, justifyContent: 'center', width: 30 },
  content: { gap: 8, paddingBottom: 28, paddingHorizontal: 12 },
  sectionTitle: { color: activePalette.text, fontSize: 14, fontWeight: '900', marginTop: 4 },
  playerCard: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 72, padding: 9 },
  rank: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 22, justifyContent: 'center', width: 22 },
  rankFirst: { backgroundColor: activePalette.primaryContainer },
  rankText: { color: activePalette.text, fontSize: 12, fontWeight: '900' },
  avatar: { alignItems: 'center', borderRadius: 999, height: 38, justifyContent: 'center', width: 38 },
  avatarText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '900' },
  playerName: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  progressTrack: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 5, marginTop: 5, overflow: 'hidden' },
  progressFill: { borderRadius: 99, height: '100%' },
  playerMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 3 },
  adjust: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  minus: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 7, borderWidth: 1, height: 30, justifyContent: 'center', width: 30 },
  plus: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 7, height: 30, justifyContent: 'center', width: 30 },
  secondary: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, height: 40, justifyContent: 'center' },
  secondaryText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  reset: { alignItems: 'center', height: 34, justifyContent: 'center' },
  resetText: { color: activePalette.textMuted, fontSize: 12, textDecorationLine: 'underline' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.68)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 8, padding: 16, paddingTop: 9 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 3, width: 38 },
  sheetHeader: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  sheetTitle: { color: activePalette.text, fontSize: 20, fontWeight: '900' },
  sheetSubtitle: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  close: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  inputRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  input: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, color: activePalette.text, flex: 1, fontSize: 20, height: 60, paddingHorizontal: 10, fontWeight: '700', },
  addButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 9, height: 42, justifyContent: 'center', paddingHorizontal: 12 },
  addText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  count: { color: activePalette.textMuted, fontSize: 12 },
  playerRow: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, minHeight: 48 },
  smallAvatar: { alignItems: 'center', borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  smallAvatarText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '900' },
  playerRowName: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: '700' },
  editSheet: { backgroundColor: activePalette.surface, borderRadius: 18, gap: 8, marginHorizontal: 18, padding: 16 },
  editAvatar: { alignItems: 'center', alignSelf: 'center', borderRadius: 999, height: 68, justifyContent: 'center', width: 68 },
  editAvatarText: { color: activePalette.primaryText, fontSize: 20, fontWeight: '900' },
  fieldLabel: { color: activePalette.textMuted, fontSize: 12, fontWeight: '700', marginTop: 3 },
  colorRow: { flexDirection: 'row', gap: 8 },
  colorDot: { borderColor: 'transparent', borderRadius: 999, borderWidth: 2, height: 26, width: 26 },
  colorDotActive: { borderColor: activePalette.text },
  danger: { alignItems: 'center', height: 34, justifyContent: 'center' },
  dangerText: { color: activePalette.danger, fontSize: 12, fontWeight: '700' },
  setupRow: { flexDirection: 'row', gap: 8 },
});
