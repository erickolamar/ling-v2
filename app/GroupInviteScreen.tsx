import { FocusButton } from '@/components/FocusLayout';
import { declineGroupInvite } from '@/services/groupsService';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  acceptGroupInvite,
  getGroupInvite, isCurrentGroupMember,
  subscribeGroupById,
} from '@/services/groupsService';
import { useAuth } from '@/providers/AuthProvider';
import { subscribeTaskById } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { getReportingFrequencyLabel, getTrackingTypeLabel, type Task } from '@/utils/types';
import type { Group, GroupRole } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const MODE_LABEL: Record<string, string> = {
  shared_ling: 'Ling partagée',
  collaborative: 'Collaboration',
  supervision: 'Supervision',
  collective: 'Contribution collective',
};
const ROLE_LABEL: Record<GroupRole, string> = {
  supervisor: 'Superviseur',
  member: 'Membre',
  observer: 'Observateur',
};

export default function GroupInviteScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [invite, setInvite] = useState<NonNullable<Awaited<ReturnType<typeof getGroupInvite>>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [alreadyMember,setAlreadyMember]=useState(false);
  const [error, setError] = useState<string | null>(null);
  const [task, setTask] = useState<Task | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);setGroup(null);setInvite(null);setAlreadyMember(false);
    let live = true;
    let stop: (() => void) | undefined;
    void getGroupInvite(token)
      .then((row) => {
        if (!live) return;
        if (!row) {
          setError('Invitation expirée ou révoquée.');
          setLoading(false);
          return;
        }
        setInvite(row);
        if(user)void isCurrentGroupMember(row.groupId).then((active)=>{if(live)setAlreadyMember(active);}).catch(()=>{});
        if(row.publicGroup){setGroup(row.publicGroup);setLoading(false);return;}
        if(!user){setLoading(false);return;}
        stop = subscribeGroupById(row.groupId, (next) => {
          setGroup(next);
          setLoading(false);
        }, (failure) => {
          setError(failure.message);
          setLoading(false);
        });
      })
      .catch((failure) => {
        if (!live) return;
        setError(failure instanceof Error ? failure.message : 'Invitation introuvable.');
        setLoading(false);
      });
    return () => { live = false; stop?.(); };
  }, [token,user?.uid]);

  useEffect(() => {
    if (!group?.sharedTaskId) {
      setTask(null);
      return undefined;
    }
    return subscribeTaskById(group.sharedTaskId, (value) => setTask(value ?? null));
  }, [group?.sharedTaskId]);

  const accept = async () => {
    if (!token || !invite || joining) return;
    setJoining(true);
    try {
      const groupId = await acceptGroupInvite(token);
      router.replace({ pathname: '/GroupDetailScreen', params: { groupId } });
    } catch (serviceError) {
      const code = typeof serviceError === 'object' && serviceError !== null && 'code' in serviceError
        ? String((serviceError as { code?: unknown }).code ?? '')
        : '';
      const message = serviceError instanceof Error ? serviceError.message : 'Réessayez.';
      const quota = code === 'resource-exhausted' || /quota exceeded|resource_exhausted/i.test(message);
      Alert.alert(
        quota ? 'Adhésion momentanément indisponible' : 'Impossible de rejoindre',
        quota
          ? 'Le serveur Firestore refuse temporairement les transactions. Aucun membre n’a été ajouté et le groupe n’a pas été modifié. Réessayez plus tard ou contactez l’administrateur du projet.'
          : message,
      );
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if(invite&&!group&&!user)return <View style={styles.center}><Text style={styles.sectionTitle}>Invitation Ling</Text><Text style={styles.text}>Connectez-vous pour retrouver l’invitation et ses règles.</Text><FocusButton label="Se connecter" onPress={()=>router.push({pathname:'/login',params:{returnTo:'/GroupInviteScreen?token='+token}})} /></View>;
  if (!group || !invite) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>{error ?? 'Invitation introuvable.'}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Invitation</Text>
        <View style={{ width: 42 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>INVITATION · {ROLE_LABEL[invite.role].toUpperCase()}</Text>
          <Text style={styles.heroTitle}>{group.name}</Text>
          <Text style={styles.heroMeta}>{group.description || 'Un engagement collectif à découvrir.'}</Text>
          <Text style={styles.heroDates}>
            {formatHumanDate(group.startDate)} → {formatHumanDate(group.endDate)}
          </Text>
          <Text style={styles.heroHint}>{MODE_LABEL[group.mode] ?? 'Groupe'}</Text>
        </View>

        {task ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{task.title}</Text>
            <Text style={styles.text}>{task.description || 'Aucune description.'}</Text>
            <Text style={styles.text}>Type : {getTrackingTypeLabel(task.trackingType)}</Text>
            <Text style={styles.text}>Fréquence : {getReportingFrequencyLabel(task.reporting.frequency)}</Text>
            <Text style={styles.text}>Objectif : {task.targetValue}</Text>
            {task.reporting.notes ? <Text style={styles.text}>Consigne : {task.reporting.notes}</Text> : null}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Comprendre le défi</Text>
          <Text style={styles.text}>
            Vous êtes invité à rejoindre un groupe de suivi. Vous verrez les règles, la période,
            les obligations de reporting et les membres avant d’accepter.
          </Text>
          <Text style={styles.text}>
            En acceptant, vous consentez à partager vos rapports avec le superviseur selon les
            permissions du groupe.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Votre place</Text>
          <Text style={styles.text}>Rôle proposé : {ROLE_LABEL[invite.role]}</Text>
          {invite.email?<Text style={styles.text}>Email invité : {invite.email}</Text>:<Text style={styles.text}>Lien de groupe · votre identité sera celle de votre compte Ling.</Text>}
          {alreadyMember?<Text style={styles.text}>Vous faites déjà partie de ce groupe.</Text>:null}
          {!user ? <Text style={styles.warning}>Connectez-vous pour accepter cette invitation.</Text> : null}
        </View>

        <Pressable
          onPress={user ? accept : () => router.push({ pathname: '/login', params: { returnTo: `/GroupInviteScreen?token=${token ?? ''}` } })}
          disabled={joining}
          style={styles.primaryButton}
        >
          {joining ? (
            <ActivityIndicator color={activePalette.primaryText} />
          ) : (
            <Text style={styles.primaryText}>{user ? alreadyMember?'Ouvrir le groupe':'Accepter l’invitation' : 'Se connecter'}</Text>
          )}
        </Pressable>
        {user&&!alreadyMember ? <FocusButton label="Décliner l’invitation" disabled={joining} onPress={async () => {
          if (!token || joining) return;
          setJoining(true);
          try { await declineGroupInvite(token); router.replace('/(tabs)/focus' as never); }
          catch (error) { Alert.alert('Action impossible', error instanceof Error ? error.message : 'Réessayez.'); }
          finally { setJoining(false); }
        }} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, flex: 1, fontSize: 18, fontWeight: '800' },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 6 },
  hero: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 18, borderWidth: 1, padding: 16 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  heroTitle: { color: activePalette.text, fontSize: 28, fontWeight: '800', marginTop: 4 },
  heroMeta: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 17, marginTop: 5 },
  heroDates: { color: activePalette.textMuted, fontSize: 12, marginTop: 10 },
  heroHint: { color: activePalette.textSecondary, fontSize: 12, marginTop: 4 },
  card: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, gap: 7, padding: 14, ...cardLook(1) },
  sectionTitle: { color: activePalette.text, fontSize: 15, fontWeight: '800' },
  text: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 17 },
  warning: { color: activePalette.gold, fontSize: 12, marginTop: 4 },
  primaryButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, height: 50, justifyContent: 'center' },
  primaryText: { color: activePalette.primaryText, fontSize: 13, fontWeight: '800' },
});
