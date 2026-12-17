import { FocusButton, FocusGrid } from '@/components/FocusLayout';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinations } from '@/services/combinationsService';
import { subscribeAllExecutions } from '@/services/tasksService';
import { subscribeTasks } from '@/services/tasksService';
import { ensureGroupCombination } from '@/services/groupsV2Service';
import {
  deleteGroup,
  createGroupInviteLink,
  inviteGroupMember,
  removeGroupMember,
  setGroupMemberRole,
  subscribeGroupById,
  subscribeGroupMembers,
  updateGroup,
  updateGroupMemberIdentity,
} from '@/services/groupsService';
import { dashboardRoute } from '@/utils/lingActions';
import { MemberSheet } from '@/components/MemberSheet';
import { getCurrentUser } from '@/services/authService';
import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { cardLook } from '@/components/kit/elevation';
import {
  countPlannedOccurrences,
  getExecutionEffectiveValue,
  type Combination,
  type Execution,
  type Group,
  type GroupCalculationMode,
  type GroupDisplayMode,
  type GroupMember,
  type GroupMode,
  type GroupRole,
  type Task,
} from '@/utils/types';

const MODE_LABEL: Record<GroupMode, string> = {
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

export default function GroupDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<GroupMode>('shared_ling');
  const [calculationMode, setCalculationMode] = useState<GroupCalculationMode>('comparative');
  const [groupTarget, setGroupTarget] = useState('');
  const [displayMode, setDisplayMode] = useState<GroupDisplayMode>('buttons');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [tolerance, setTolerance] = useState('0');
  const [ranking, setRanking] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<GroupRole>('member');
  const [inviteLink, setInviteLink] = useState('');
  const [invitedEmail, setInvitedEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [combinations, setCombinations] = useState<Combination[]>([]);
  const [linkedTab, setLinkedTab] = useState<'ling' | 'combination'>('ling');
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [sheetMember, setSheetMember] = useState<GroupMember | null>(null);

  useEffect(() => {
    if (!groupId) {
      setLoading(false);
      return undefined;
    }
    const stopGroup = subscribeGroupById(groupId, (row) => {
      setGroup(row);
      if (row) {
        setName(row.name);
        setDescription(row.description);
        setMode(row.mode);
        setCalculationMode(row.calculationMode ?? 'comparative');
        setGroupTarget(row.groupTarget != null ? String(row.groupTarget) : '');
        setDisplayMode(row.displayMode ?? 'buttons');
        setStartDate(row.startDate);
        setEndDate(row.endDate);
        setDeadline(row.reportDeadline ?? '');
        setTolerance(String(row.toleranceMinutes ?? 0));
        setRanking(Boolean(row.rankingEnabled));
        setLinkedTab(row.combinationId ? 'combination' : 'ling');
      }
      setLoading(false);
    }, (error) => {
      console.warn('GroupDetail', error);
      setLoading(false);
    });
    const stopMembers = subscribeGroupMembers(groupId, setMembers);
    return () => {
      stopGroup();
      stopMembers();
    };
  }, [groupId]);

  useEffect(() => {
    const stopTasks = subscribeTasks(setTasks);
    const stopCombinations = subscribeCombinations(setCombinations);
    const stopExecutions = subscribeAllExecutions(setExecutions);
    return () => {
      stopTasks();
      stopCombinations();
      stopExecutions();
    };
  }, []);

  const discipline = (() => {
    if (!group) return null;
    const activeMembers = members.filter((member) => member.status === 'active');
    const linkedIds = group.combinationId
      ? combinations.find((item) => item.id === group.combinationId)?.memberIds ?? []
      : group.sharedTaskId
        ? [group.sharedTaskId]
        : [];
    const linkedTasks = tasks.filter((task) => linkedIds.includes(task.id));
    const today = new Date().toISOString().slice(0, 10);
    const periodEnd = group.endDate < today ? group.endDate : today;
    const plannedPerMember = linkedTasks.length
      ? Math.max(
          ...linkedTasks.map((task) =>
            countPlannedOccurrences(
              group.startDate,
              periodEnd,
              task.reporting.frequency,
            ),
          ),
        )
      : 0;
    const expected = plannedPerMember * activeMembers.length;
    const rows = executions.filter(
      (execution) =>
        linkedIds.includes(execution.taskId) &&
        execution.date >= group.startDate &&
        execution.date <= periodEnd,
    );
    const deadline = group.reportDeadline || '23:59';
    const tolerance = Math.max(0, group.toleranceMinutes ?? 0);
    const toMinutes = (value: string) => {
      const [hours, minutes] = value.split(':').map(Number);
      return (hours || 0) * 60 + (minutes || 0);
    };
    let onTime = 0;
    let inTolerance = 0;
    let late = 0;
    rows.forEach((execution) => {
      const createdAt = execution.createdAt
        ? new Date(execution.createdAt)
        : new Date(`${execution.date}T23:59:59`);
      const minutes = createdAt.getHours() * 60 + createdAt.getMinutes();
      const limit = toMinutes(deadline);
      if (minutes <= limit) onTime += 1;
      else if (minutes <= limit + tolerance) inTolerance += 1;
      else late += 1;
    });
    const missing = Math.max(0, expected - rows.length);
    const received = rows.length;
    const perMember = activeMembers.map((member) => {
      const memberRows = rows.filter(
        (execution) =>
          execution.ownerId === member.userId ||
          execution.ownerEmail === member.email,
      );
      return {
        member,
        received: memberRows.length,
        missing: Math.max(0, plannedPerMember - memberRows.length),
        performance:
          plannedPerMember > 0
            ? Math.min(100, Math.round((memberRows.length / plannedPerMember) * 100))
            : null,
      };
    });
    const attention = activeMembers.filter((member) => {
      const memberRows = rows.filter(
        (execution) =>
          execution.ownerId === member.userId ||
          execution.ownerEmail === member.email,
      );
      return memberRows.length === 0 && group.startDate <= today;
    });
    const performance =
      expected > 0 ? Math.min(100, Math.round((received / expected) * 100)) : null;
    const punctuality =
      expected > 0 ? Math.min(100, Math.round((onTime / expected) * 100)) : null;
    return {
      activeMembers,
      expected,
      received,
      onTime,
      inTolerance,
      late,
      missing,
      attention,
      perMember,
      performance,
      punctuality,
      linkedTasks,
    };
  })();

  const save = async () => {
    if (!group || saving) return;
    setSaving(true);
    try {
      await updateGroup(group.id, {
        name,
        description,
        mode,
        calculationMode,
        groupTarget: Number(groupTarget) || undefined,
        displayMode,
        startDate,
        endDate,
        reportDeadline: deadline || undefined,
        toleranceMinutes: Number(tolerance) || 0,
        rankingEnabled: ranking,
        sharedTaskId: linkedTab === 'ling' ? group.sharedTaskId : undefined,
        combinationId: linkedTab === 'combination' ? group.combinationId : undefined,
      });
      setSettingsOpen(false);
    } catch (serviceError) {
      Alert.alert('Modification impossible', serviceError instanceof Error ? serviceError.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const invite = async () => {
    if (!group || saving) return;
    if (!email.trim()) {
      Alert.alert('Email requis', 'Saisissez l’email du membre.');
      return;
    }
    setSaving(true);
    try {
      const token = await inviteGroupMember({ groupId: group.id, email, role });
      const link = `${typeof window !== 'undefined' ? window.location.origin : ''}/GroupInviteScreen?token=${token}`;
      setInviteLink(link);
      setInvitedEmail(email.trim().toLowerCase());
      setEmail('');
    } catch (serviceError) {
      Alert.alert('Invitation impossible', serviceError instanceof Error ? serviceError.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const createOpenLink = async () => {
    if(!group||saving)return;setSaving(true);
    try{const token=await createGroupInviteLink(group.id,role);setInviteLink((typeof window!=='undefined'?window.location.origin:'')+'/GroupInviteScreen?token='+token);setInvitedEmail('');}
    catch(error){Alert.alert('Lien indisponible',error instanceof Error?error.message:'Réessayez.');}
    finally{setSaving(false);}
  };

  const sendInviteEmail = async () => {
    if (!inviteLink || !group) return;
    const subject = `Invitation au groupe ${group.name}`;
    const body = [
      `Bonjour,`,
      '',
      `Vous êtes invité(e) à rejoindre le groupe « ${group.name} ».`,
      group.description ? `${group.description}` : '',
      `Période : ${formatHumanDate(group.startDate)} → ${formatHumanDate(group.endDate)}.`,
      '',
      `Pour découvrir le défi et accepter l’invitation :`,
      inviteLink,
      '',
      'Ce lien est personnel et permet de consulter le groupe avant de le rejoindre.',
    ].filter(Boolean).join('\n');
    const url = `mailto:${encodeURIComponent(invitedEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try {
      if (typeof window !== 'undefined') {
        window.location.href = url;
      } else {
        await Linking.openURL(url);
      }
    } catch {
      Alert.alert('Messagerie indisponible', 'Copiez le lien d’invitation ci-dessous.');
    }
  };

  const copyInvite = async () => {
    if (!inviteLink) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(inviteLink);
      }
      Alert.alert('Lien copié', inviteLink);
    } catch {
      Alert.alert('Lien d’invitation', inviteLink);
    }
  };

  const confirmIdentity = (member: GroupMember) => {
    if (!group) return;
    const targetGroup = group;
    Alert.alert('Confirmer cette personne ?', `${member.displayName || member.email}\n\nL’identité sera marquée comme confirmée dans le groupe.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Confirmer', onPress: () => void updateGroupMemberIdentity(targetGroup.id, member.id, 'confirmed').catch((error) => Alert.alert('Mise à jour impossible', error instanceof Error ? error.message : 'Réessayez.')) },
    ]);
  };

  const changeRole = (member: GroupMember, next: GroupRole) => {
    if (!group) return;
    void setGroupMemberRole(group.id, member.id, next).catch((error) =>
      Alert.alert('Rôle non modifié', error instanceof Error ? error.message : 'Réessayez.'),
    );
  };

  const remove = (member: GroupMember) => {
    if (!group) return;
    Alert.alert('Retirer ce membre ?', member.email, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: () => {
          void removeGroupMember(group.id, member.id).catch((error) =>
            Alert.alert('Retrait impossible', error instanceof Error ? error.message : 'Réessayez.'),
          );
        },
      },
    ]);
  };

  const destroy = () => {
    if (!group) return;
    Alert.alert(
      'Supprimer le groupe ?',
      'Les Ling sources et leurs données seront conservées.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteGroup(group.id);
              router.back();
            } catch (error) {
              Alert.alert('Suppression impossible', error instanceof Error ? error.message : 'Réessayez.');
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if (!group || !discipline) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>Groupe introuvable.</Text>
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
          <Text style={styles.headerTitle} numberOfLines={1}>{group.name}</Text>
          <Text style={styles.headerMeta}>{MODE_LABEL[group.mode]} · {group.membersCount} membres</Text>
        </View>
        <Pressable onPress={() => setSettingsOpen(true)} style={styles.headerButton}>
          <Ionicons name="settings-outline" size={19} color={activePalette.textSecondary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>GROUPE</Text>
          <Text style={styles.heroTitle}>{group.name}</Text>
          <Text style={styles.heroMeta}>{group.description || 'Aucune description'}</Text>
          <Text style={styles.heroDates}>{formatHumanDate(group.startDate)} → {formatHumanDate(group.endDate)}</Text>
        </View>

        <View style={styles.kpiRow}>
          <Pressable onPress={() => router.push({ pathname: '/GroupReportScreen', params: { groupId: group.id } })} style={styles.kpi}><Text style={styles.kpiLabel}>Performance</Text><Text style={styles.kpiValue}>{discipline.performance != null ? `${discipline.performance}%` : '—'}</Text></Pressable>
          <Pressable onPress={() => router.push({ pathname: '/GroupReportScreen', params: { groupId: group.id } })} style={styles.kpi}><Text style={styles.kpiLabel}>Rapports</Text><Text style={styles.kpiValue}>{discipline.received}/{discipline.expected}</Text></Pressable>
          <Pressable onPress={() => router.push({ pathname: '/GroupAttentionScreen', params: { groupId: group.id } })} style={styles.kpi}><Text style={styles.kpiLabel}>Attention</Text><Text style={styles.kpiValue}>{discipline.attention.length}</Text></Pressable>
        </View>

        {group.sharedTaskId || group.combinationId ? (
          <Pressable
            onPress={() => router.push({ pathname: '/GroupExecutionScreen', params: { groupId: group.id } })}
            style={styles.groupExecuteButton}
          >
            <Ionicons name="play-circle-outline" size={18} color={activePalette.primaryText} />
            <Text style={styles.groupExecuteText}>Exécuter en groupe</Text>
          </Pressable>
        ) : null}

        <View style={styles.quickLinks}>
          <Pressable onPress={() => router.push({ pathname: '/GroupAttentionScreen', params: { groupId: group.id } })} style={styles.quickLink}>
            <Ionicons name="alert-circle-outline" size={15} color={activePalette.gold} />
            <Text style={styles.quickLinkText}>Mon attention</Text>
          </Pressable>
          <Pressable onPress={() => router.push({ pathname: '/GroupReportScreen', params: { groupId: group.id } })} style={styles.quickLink}>
            <Ionicons name="document-text-outline" size={15} color={activePalette.primary} />
            <Text style={styles.quickLinkText}>Rapport</Text>
          </Pressable>
          <Pressable onPress={() => router.push({ pathname: '/GroupRankingScreen', params: { groupId: group.id } })} style={styles.quickLink}>
            <Ionicons name="podium-outline" size={15} color={activePalette.primary} />
            <Text style={styles.quickLinkText}>Scores</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Membres</Text>
          <Pressable onPress={() => setInviteOpen(true)} style={styles.inviteButton}>
            <Ionicons name="person-add-outline" size={14} color={activePalette.primary} />
            <Text style={styles.inviteText}>Inviter</Text>
          </Pressable>
        </View>
        <View style={styles.memberList}>
          {members.map((member) => (
            <View key={member.id} style={styles.memberRow}>
              <View style={styles.memberAvatar}>
                <Text style={styles.memberAvatarText}>{(member.displayName || member.email || '?').slice(0, 1).toUpperCase()}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Fiche de ${member.displayName || member.email}`} onPress={() => setSheetMember(member)} style={{ flex: 1 }}>
                <Text style={[styles.memberName, { textDecorationLine: 'underline' }]} numberOfLines={1}>{member.displayName || member.email}</Text>
                <Text style={styles.memberMeta}>
                  {member.status === 'invited' ? 'Invité · ' : ''}{ROLE_LABEL[member.role]}{member.identityStatus === 'provisional' ? ' · identité à confirmer' : member.identityStatus === 'confirmed' ? ' · identité confirmée' : ''}
                  {(() => {
                    const stat = discipline.perMember.find((item) => item.member.id === member.id);
                    return stat
                      ? ` · ${stat.performance != null ? `${stat.performance} %` : '—'} · ${stat.received} rapport${stat.received > 1 ? 's' : ''}`
                      : '';
                  })()}
                </Text>
              </Pressable>
              {member.identityStatus === 'provisional' ? (
                <Pressable onPress={() => confirmIdentity(member)} style={styles.identityButton}>
                  <AliveCheck size={11} color={activePalette.primary} />
                  <Text style={styles.identityButtonText}>Confirmer</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => changeRole(member, member.role === 'member' ? 'observer' : member.role === 'observer' ? 'supervisor' : 'member')} style={styles.roleButton}>
                <Text style={styles.roleButtonText}>{ROLE_LABEL[member.role]}</Text>
              </Pressable>
              <Pressable onPress={() => remove(member)} style={styles.removeButton}>
                <Ionicons name="close" size={15} color={activePalette.textMuted} />
              </Pressable>
            </View>
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Discipline</Text>
          <Text style={styles.memberMeta}>Période observée</Text>
        </View>
        <View style={styles.disciplineCard}>
          <View style={styles.disciplineRow}><Text style={styles.disciplineLabel}>Exécution</Text><Text style={styles.disciplineValue}>{discipline.performance != null ? `${discipline.performance} %` : 'Non applicable'}</Text></View>
          <View style={styles.disciplineRow}><Text style={styles.disciplineLabel}>Ponctualité</Text><Text style={styles.disciplineValue}>{discipline.punctuality != null ? `${discipline.punctuality} %` : 'Non applicable'}</Text></View>
          <View style={styles.disciplineRow}><Text style={styles.disciplineLabel}>À temps</Text><Text style={styles.disciplineValue}>{discipline.onTime}</Text></View>
          <View style={styles.disciplineRow}><Text style={styles.disciplineLabel}>En tolérance</Text><Text style={styles.disciplineValue}>{discipline.inTolerance}</Text></View>
          <View style={styles.disciplineRow}><Text style={styles.disciplineLabel}>En retard / manquants</Text><Text style={[styles.disciplineValue, { color: activePalette.danger }]}>{discipline.late} / {discipline.missing}</Text></View>
        </View>
        {discipline.attention.length > 0 ? (
          <View style={styles.attentionCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="alert-circle-outline" size={16} color={activePalette.gold} />
              <Text style={styles.attentionTitle}>Mon attention</Text>
            </View>
            {discipline.attention.slice(0, 4).map((member) => (
              <Text key={member.id} style={styles.attentionText}>
                {member.displayName || member.email} · aucun rapport sur la période
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Ling du groupe</Text>
          {group.combinationId ? <Text style={styles.sectionMeta}>Combinaison V2 liée</Text> : null}
        </View>
        {!group.combinationId && group.sharedTaskId ? (
          <Pressable
            onPress={async () => {
              if (repairing || !group) return;
              setRepairing(true);
              try {
                await ensureGroupCombination(group.id);
              } catch (error) {
                Alert.alert('Conversion impossible', error instanceof Error ? error.message : 'Réessayez.');
              } finally {
                setRepairing(false);
              }
            }}
            style={styles.repairButton}
          >
            {repairing ? <ActivityIndicator color={activePalette.primaryText} /> : <><Ionicons name="git-merge-outline" size={14} color={activePalette.primaryText} /><Text style={styles.repairText}>Créer la combinaison V2 liée</Text></>}
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            if (group.sharedTaskId) {
              router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: group.sharedTaskId, tab: 'graphs' } });
            } else if (group.combinationId) {
              router.push({ pathname: '/CombinationDetailScreen', params: { combinationId: group.combinationId } });
            } else {
              setSettingsOpen(true);
            }
          }}
          style={styles.linkedCard}
        >
          <Ionicons name="link-outline" size={18} color={activePalette.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.linkedTitle}>
              {group.combinationId
                ? combinations.find((item) => item.id === group.combinationId)?.name ?? 'Combinaison liée'
                : group.sharedTaskId
                  ? tasks.find((task) => task.id === group.sharedTaskId)?.title ?? 'Ling liée'
                  : 'Aucune ressource liée'}
            </Text>
            <Text style={styles.memberMeta}>
              {group.sharedTaskId || group.combinationId
                ? 'Ressource suivie par le groupe'
                : 'Touchez pour choisir une Ling ou une combinaison'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
        </Pressable>

        <Pressable
          onPress={() => router.push({ pathname: '/GroupReportsScreen', params: { groupId: group.id } })}
          style={styles.linkedCard}
        >
          <Ionicons name="document-text-outline" size={18} color={activePalette.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.linkedTitle}>Rapports du groupe</Text>
            <Text style={styles.memberMeta}>Contributions et rapports des membres</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
        </Pressable>

        <Pressable onPress={destroy} style={styles.deleteButton}>
          <Ionicons name="trash-outline" size={15} color={activePalette.danger} />
          <Text style={styles.deleteText}>Supprimer le groupe</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={inviteOpen} transparent animationType="slide" onRequestClose={() => setInviteOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setInviteOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Inviter un membre</Text>
            <Text style={styles.fieldLabel}>Email</Text>
            <TextInput value={email} onChangeText={setEmail} placeholder="ami@mail.com" placeholderTextColor={activePalette.textMuted} autoCapitalize="none" style={styles.input} />
            <Text style={styles.fieldLabel}>Rôle</Text>
            <View style={styles.chips}>
              {(['member', 'observer', 'supervisor'] as GroupRole[]).map((item) => (
                <Pressable key={item} onPress={() => setRole(item)} style={[styles.chip, role === item && styles.chipActive]}>
                  <Text style={[styles.chipText, role === item && styles.chipTextActive]}>{ROLE_LABEL[item]}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={invite} disabled={saving} style={styles.primaryButton}>
              {saving ? <ActivityIndicator color={activePalette.primaryText} /> : <Text style={styles.primaryText}>Créer l’invitation</Text>}
            </Pressable>
            <FocusButton label="Créer un lien de groupe" disabled={saving||role==='supervisor'} onPress={()=>void createOpenLink()} />
            {role==='supervisor'?<Text style={styles.fieldLabel}>L’invitation d’un superviseur est nominative.</Text>:null}
            {inviteLink ? (
              <>
                {invitedEmail?<Pressable onPress={sendInviteEmail} style={styles.emailButton}>
                  <Ionicons name="mail-outline" size={17} color={activePalette.primaryText} />
                  <Text style={styles.emailText}>Envoyer l’invitation par email</Text>
                </Pressable>:null}
                <Pressable onPress={copyInvite} style={styles.linkCopy}>
                  <Ionicons name="link-outline" size={16} color={activePalette.primary} />
                  <Text style={styles.linkText} numberOfLines={2}>{inviteLink}</Text>
                </Pressable>
              </>
            ) : null}
            <Text style={styles.hint}>Le lien token permet de consulter le défi, puis d’accepter après connexion.</Text>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setSettingsOpen(false)} />
          <ScrollView style={[styles.sheet, { maxHeight: '92%', paddingBottom: Math.max(insets.bottom, 16) }]} contentContainerStyle={{ gap: 2 }}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Paramètres du groupe</Text>
            <Text style={styles.fieldLabel}>Nom</Text>
            <TextInput value={name} onChangeText={setName} style={styles.input} />
            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput value={description} onChangeText={setDescription} multiline style={[styles.input, { minHeight: 52, textAlignVertical: 'top' }]} />
            <Text style={styles.fieldLabel}>Mode</Text>
            <View style={styles.chips}>
              {(Object.keys(MODE_LABEL) as GroupMode[]).map((item) => (
                <Pressable key={item} onPress={() => setMode(item)} style={[styles.chip, mode === item && styles.chipActive]}>
                  <Text style={[styles.chipText, mode === item && styles.chipTextActive]}>{MODE_LABEL[item]}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Calcul du groupe</Text>
            <View style={styles.chips}>
              {([
                ['comparative', 'Comparatif'],
                ['cumulative', 'Cumulé'],
                ['common', 'Ling commune'],
              ] as const).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => setCalculationMode(value)}
                  style={[styles.chip, calculationMode === value && styles.chipActive]}
                >
                  <Text style={[styles.chipText, calculationMode === value && styles.chipTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Affichage des résultats</Text>
            <View style={styles.chips}>
              {([
                ['buttons', 'Boutons'],
                ['bars', 'Barres'],
              ] as const).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => setDisplayMode(value)}
                  style={[styles.chip, displayMode === value && styles.chipActive]}
                >
                  <Text style={[styles.chipText, displayMode === value && styles.chipTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Objectif du groupe (optionnel)</Text>
            <TextInput
              value={groupTarget}
              onChangeText={setGroupTarget}
              keyboardType="numeric"
              placeholder="Calculé automatiquement si vide"
              placeholderTextColor={activePalette.textMuted}
              style={styles.input}
            />
            <View style={styles.dateRow}>
              <View style={{ flex: 1 }}><Text style={styles.fieldLabel}>Début</Text><DateInput accessibilityLabel="Date de début" value={startDate} onChangeText={setStartDate} style={styles.input} /></View>
              <View style={{ flex: 1 }}><Text style={styles.fieldLabel}>Fin</Text><DateInput accessibilityLabel="Date de fin" value={endDate} onChangeText={setEndDate} style={styles.input} /></View>
            </View>
            <View style={styles.dateRow}>
              <View style={{ flex: 1 }}><Text style={styles.fieldLabel}>Heure limite</Text><TimeInput accessibilityLabel="Heure limite" value={deadline} onChangeText={setDeadline} style={styles.input} /></View>
              <View style={{ flex: 1 }}><Text style={styles.fieldLabel}>Tolérance (min)</Text><TextInput value={tolerance} onChangeText={setTolerance} keyboardType="numeric" style={styles.input} /></View>
            </View>
            <Text style={styles.fieldLabel}>Ressource suivie</Text>
            <View style={styles.linkedTabs}>
              <Pressable onPress={() => setLinkedTab('ling')} style={[styles.linkedTab, linkedTab === 'ling' && styles.linkedTabActive]}>
                <Text style={[styles.linkedTabText, linkedTab === 'ling' && styles.linkedTabTextActive]}>Ling</Text>
              </Pressable>
              <Pressable onPress={() => setLinkedTab('combination')} style={[styles.linkedTab, linkedTab === 'combination' && styles.linkedTabActive]}>
                <Text style={[styles.linkedTabText, linkedTab === 'combination' && styles.linkedTabTextActive]}>Combinaison</Text>
              </Pressable>
            </View>
            <FocusGrid
              key={linkedTab}
              items={linkedTab === 'ling' ? tasks.map((task) => ({ id: task.id, label: task.title }))
                : combinations.map((combination) => ({ id: combination.id, label: combination.name }))}
              itemKey={(item) => item.id}
              label="Pages des ressources de groupe"
              renderItem={(item) => <FocusButton label={item.label}
                primary={item.id === (linkedTab === 'ling' ? group.sharedTaskId : group.combinationId)}
                onPress={() => setGroup(linkedTab === 'ling'
                  ? { ...group, sharedTaskId: item.id, combinationId: undefined }
                  : { ...group, combinationId: item.id, sharedTaskId: undefined })}
              />}
            />

            <Pressable onPress={() => setRanking((current) => !current)} style={styles.toggleRow}>
              <View style={{ flex: 1 }}><Text style={styles.toggleTitle}>Classement</Text><Text style={styles.hint}>Désactivé par défaut, jamais un score global inventé.</Text></View>
              <Ionicons name={ranking ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={ranking ? activePalette.primary : activePalette.textMuted} />
            </Pressable>
            <Pressable onPress={save} disabled={saving} style={styles.primaryButton}>
              {saving ? <ActivityIndicator color={activePalette.primaryText} /> : <Text style={styles.primaryText}>Enregistrer</Text>}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      {group && discipline ? (
        <MemberSheet
          visible={sheetMember !== null}
          member={sheetMember}
          group={group}
          members={members}
          linkedTasks={discipline.linkedTasks}
          executions={executions}
          viewer={{ uid: getCurrentUser()?.uid, email: getCurrentUser()?.email }}
          onClose={() => setSheetMember(null)}
          onOpenLing={(task) => router.push(dashboardRoute(task))}
          onOpenFull={(member) => router.push({ pathname: '/GroupMemberScreen', params: { groupId: group.id, taskId: discipline.linkedTasks[0]?.id ?? group.sharedTaskId ?? '', memberId: member.id } })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  repairButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 9, flexDirection: 'row', gap: 5, height: 36, justifyContent: 'center', marginBottom: 6 },
  repairText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '800' },

  sectionMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },

  identityButton: { alignItems: 'center', borderColor: activePalette.primary, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 2, paddingHorizontal: 6, paddingVertical: 3 },
  identityButtonText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },

  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 6 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, flex: 1, fontSize: 18, fontWeight: '800' },
  headerMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 4 },
  hero: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 18, borderWidth: 1, padding: 16 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  heroTitle: { color: activePalette.text, fontSize: 25, fontWeight: '800', marginTop: 3 },
  heroMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 4 },
  heroDates: { color: activePalette.textMuted, fontSize: 12, marginTop: 8 },
  kpiRow: { flexDirection: 'row', gap: 7 },
  kpi: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, flex: 1, gap: 2, padding: 10, ...cardLook(1) },
  kpiLabel: { color: activePalette.textMuted, fontSize: 12 },
  kpiValue: { color: activePalette.text, fontSize: 21, fontWeight: '900' },
  groupExecuteButton: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 12, flexDirection: "row", gap: 7, height: 48, justifyContent: "center" },
  groupExecuteText: { color: activePalette.primaryText, fontSize: 12.5, fontWeight: "800" },
  quickLinks: { flexDirection: "row", gap: 7 },
  quickLink: { alignItems: "center", backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flex: 1, flexDirection: "row", gap: 5, height: 36, justifyContent: "center" },
  quickLinkText: { color: activePalette.text, fontSize: 12, fontWeight: "700" },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  sectionTitle: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  inviteButton: { alignItems: 'center', flexDirection: 'row', gap: 4, paddingVertical: 4 },
  inviteText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  memberList: { gap: 6 },
  memberRow: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 54, paddingHorizontal: 9, paddingVertical: 6 },
  memberAvatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 32, justifyContent: 'center', width: 32 },
  memberAvatarText: { color: activePalette.primary, fontSize: 13, fontWeight: '800' },
  memberName: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  memberMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  roleButton: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 4 },
  roleButtonText: { color: activePalette.textSecondary, fontSize: 12 },
  removeButton: { alignItems: 'center', height: 26, justifyContent: 'center', width: 24 },
  linkedTabs: { flexDirection: "row", gap: 6, marginBottom: 6 },
  linkedTab: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  linkedTabActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  linkedTabText: { color: activePalette.textSecondary, fontSize: 12 },
  linkedTabTextActive: { color: activePalette.primary, fontWeight: "800" },
  disciplineCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, gap: 4, padding: 12, ...cardLook(1) },
  disciplineRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 28 },
  disciplineLabel: { color: activePalette.textSecondary, fontSize: 12 },
  disciplineValue: { color: activePalette.text, fontSize: 12, fontWeight: "800" },
  attentionCard: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary, borderRadius: 12, borderWidth: 1, gap: 3, padding: 11 },
  attentionTitle: { color: activePalette.primary, fontSize: 12, fontWeight: "800" },
  attentionText: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 16 },
  linkedCard: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 9, padding: 11 },
  linkedTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  deleteButton: { alignItems: 'center', alignSelf: 'center', flexDirection: 'row', gap: 5, marginTop: 10, padding: 8 },
  deleteText: { color: activePalette.danger, fontSize: 12, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingTop: 10 },
  sheetHandle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  sheetTitle: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  fieldLabel: { color: activePalette.textSecondary, fontSize: 12, marginTop: 9, marginBottom: 4 },
  input: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, color: activePalette.text, minHeight: 60, paddingHorizontal: 10, paddingVertical: 7, fontSize: 20, fontWeight: '700', },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 },
  chipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  chipText: { color: activePalette.textSecondary, fontSize: 12 },
  chipTextActive: { color: activePalette.primary, fontWeight: '800' },
  primaryButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 11, height: 46, justifyContent: 'center', marginTop: 12 },
  primaryText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '800' },
  emailButton: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 11, flexDirection: "row", gap: 7, height: 44, justifyContent: "center", marginTop: 8 },
  emailText: { color: activePalette.primaryText, fontSize: 12, fontWeight: "800" },
  linkCopy: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 10, flexDirection: 'row', gap: 6, marginTop: 8, padding: 9 },
  linkText: { color: activePalette.primary, flex: 1, fontSize: 12 },
  hint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 6 },
  dateRow: { flexDirection: 'row', gap: 8 },
  toggleRow: { alignItems: 'center', flexDirection: 'row', gap: 8, marginTop: 12 },
  toggleTitle: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
});
