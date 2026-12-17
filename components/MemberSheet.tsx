import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { logGroupIntervention } from '@/services/groupsService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { lingAccess, type Viewer } from '@/utils/lingAccess';
import { computeMemberContribution } from '@/utils/memberContribution';
import { getExecutionEffectiveValue, type Execution, type Group, type GroupMember, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
type Tab = 'essentiel' | 'lings' | 'historique';
const ROLE: Record<string, string> = { supervisor: 'Superviseur', member: 'Membre', observer: 'Observateur' };

type Props = {
  visible: boolean;
  member: GroupMember | null;
  group: Group;
  members: GroupMember[];
  linkedTasks: Task[];
  executions: Execution[];
  viewer: Viewer;
  onClose: () => void;
  /** Ouvre la fiche du Ling (déjà autorisé). */
  onOpenLing: (task: Task) => void;
  /** Ouvre la page complète du membre. */
  onOpenFull: (member: GroupMember) => void;
};

/** Fiche d'un membre dans un groupe : performance, Ling qui l'expliquent, historique court. */
export function MemberSheet({ visible, member, group, members, linkedTasks, executions, viewer, onClose, onOpenLing, onOpenFull }: Props) {
  const [tab, setTab] = useState<Tab>('essentiel');
  const [notice, setNotice] = useState<string | null>(null);
  const [lock, setLock] = useState<string | null>(null);
  const data = useMemo(
    () => (member ? computeMemberContribution({ group, member, linkedTasks, executions }) : null),
    [group, member, linkedTasks, executions],
  );
  if (!member || !data) return null;
  const name = member.displayName || member.email;
  const canRemind = lingAccess({ ownerId: group.ownerId }, viewer).canEdit || members.some((m) => m.role === 'supervisor' && m.email === viewer.email);
  const perfColor = data.performance == null ? p.textMuted : data.performance >= 80 ? p.success : data.performance >= 50 ? p.warning : p.danger;

  const openLing = (task: Task) => {
    const access = lingAccess(task, viewer, [{ group, members, linkedTaskIds: linkedTasks.map((t) => t.id), taskId: task.id }]);
    if (!access.canOpen) { setLock(access.reason ?? 'Ouverture impossible.'); return; }
    onClose();
    onOpenLing(task);
  };
  const remind = async () => {
    try {
      await logGroupIntervention({ groupId: group.id, memberId: member.id, memberLabel: name, type: 'reminder', message: 'Rappel : pensez à envoyer votre rapport.' });
      setNotice('Rappel enregistré dans le journal du groupe.');
    } catch { setNotice('Rappel impossible pour le moment.'); }
  };
  const close = () => { setTab('essentiel'); setNotice(null); setLock(null); onClose(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={s.overlay}>
        <Pressable style={s.backdrop} onPress={close} accessibilityLabel="Fermer" />
        <View style={s.sheet}>
          <View style={s.handle} />
          <View style={s.head}>
            <View style={s.avatar}><Text style={s.avatarText}>{name.slice(0, 2).toUpperCase()}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={s.title}>{name}</Text>
              <Text numberOfLines={1} style={s.sub}>{ROLE[member.role] ?? member.role} · {group.name}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={close} style={s.close}><Ionicons name="close" size={22} color={p.text} /></Pressable>
          </View>
          <View accessibilityRole="tablist" style={s.tabs}>
            {([['essentiel', 'Essentiel'], ['lings', 'Ses Ling'], ['historique', 'Historique']] as const).map(([id, label]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={[s.tab, tab === id && s.tabOn]}>
                <Text style={[s.tabText, tab === id && { color: p.primaryText }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
            {tab === 'essentiel' ? (
              <>
                <Pressable accessibilityRole="button" onPress={() => setTab('lings')} style={s.card}>
                  <Text style={s.k}>Performance dans le groupe ›</Text>
                  <Text style={[s.big, { color: perfColor }]}>{data.performance == null ? '—' : `${data.performance} %`}</Text>
                  <View style={s.track}><View style={[s.fill, { width: `${data.performance ?? 0}%`, backgroundColor: perfColor }]} /></View>
                  <Text style={s.k}>Touchez pour voir les Ling qui l’expliquent</Text>
                </Pressable>
                <View style={s.tiles}>
                  <View style={s.tile}><Text style={s.k}>Rapports</Text><Text style={s.tileV}>{data.received}/{data.planned}</Text></View>
                  <View style={s.tile}><Text style={s.k}>Ling suivis</Text><Text style={s.tileV}>{data.lings.length}</Text></View>
                  <View style={s.tile}><Text style={s.k}>Dernier</Text><Text numberOfLines={1} style={s.tileV}>{data.last ? formatHumanDate(data.last.date) : '—'}</Text></View>
                </View>
                {linkedTasks[0] ? (
                  <Pressable accessibilityRole="button" onPress={() => openLing(linkedTasks[0])} style={s.row}>
                    <View style={{ flex: 1 }}><Text style={s.rowT}>Objectif du groupe</Text><Text numberOfLines={1} style={s.k}>{linkedTasks[0].title}{group.groupTarget ? ` · cible ${group.groupTarget}` : ''}</Text></View>
                    <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
                  </Pressable>
                ) : null}
              </>
            ) : null}
            {tab === 'lings' ? (
              data.lings.length ? data.lings.map((item) => {
                const access = lingAccess(item.task, viewer, [{ group, members, linkedTaskIds: linkedTasks.map((t) => t.id), taskId: item.task.id }]);
                return (
                  <Pressable key={item.task.id} accessibilityRole="button" accessibilityLabel={`${item.task.title}${access.canOpen ? '' : ', accès restreint'}`} onPress={() => openLing(item.task)} style={[s.row, !access.canOpen && { opacity: 0.6 }]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={s.rowT}>{item.task.title}</Text>
                      <Text style={s.k}>{item.percent == null ? 'Rien d’attendu' : `${item.percent} %`} · {item.done}/{item.planned} · pèse {item.weight} %</Text>
                      <View style={s.track}><View style={[s.fill, { width: `${item.percent ?? 0}%`, backgroundColor: p.primary }]} /></View>
                    </View>
                    <Ionicons name={access.canOpen ? 'chevron-forward' : 'lock-closed-outline'} size={16} color={p.textMuted} />
                  </Pressable>
                );
              }) : <Text style={s.k}>Aucun Ling suivi dans ce groupe pour le moment.</Text>
            ) : null}
            {tab === 'historique' ? (
              <>
                {data.recent.length ? data.recent.map((execution) => {
                  const task = linkedTasks.find((t) => t.id === execution.taskId);
                  return (
                    <View key={execution.id} style={s.row}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.rowT}>{formatHumanDate(execution.date)}</Text>
                        <Text numberOfLines={1} style={s.k}>{task?.title ?? 'Ling'} · {getExecutionEffectiveValue(execution)}</Text>
                      </View>
                      <Text style={[s.chip, { color: execution.reportStatus === 'sent' ? p.success : p.warning }]}>{execution.reportStatus === 'sent' ? 'Envoyé' : 'À envoyer'}</Text>
                    </View>
                  );
                }) : <Text style={s.k}>Aucune exécution pour ce membre.</Text>}
                <Pressable accessibilityRole="button" onPress={() => { close(); onOpenFull(member); }} style={s.linkBtn}><Text style={s.linkText}>Voir tout</Text></Pressable>
              </>
            ) : null}
          </ScrollView>
          {lock ? <View style={s.lock}><Text style={s.rowT}>Ouverture impossible</Text><Text style={s.k}>{lock}</Text><Pressable accessibilityRole="button" onPress={() => setLock(null)} style={s.linkBtn}><Text style={s.linkText}>Fermer</Text></Pressable></View> : null}
          {notice ? <Text style={[s.k, { color: p.success, fontWeight: '700' }]}>{notice}</Text> : null}
          <View style={s.actions}>
            <Pressable accessibilityRole="button" disabled={!member.email} onPress={() => void Linking.openURL(`mailto:${member.email}`).catch(() => setNotice(member.email))} style={[s.act, !member.email && { opacity: 0.45 }]}><Text style={s.actText}>Joindre</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={!canRemind} onPress={() => void remind()} style={[s.act, !canRemind && { opacity: 0.45 }]}><Text style={s.actText}>Envoyer un rappel</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => { close(); onOpenFull(member); }} style={s.act}><Text style={s.actText}>Plus</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(7,13,26,0.45)', bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: 8, maxHeight: '88%', padding: 14, paddingBottom: 20 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, width: 40 },
  head: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  avatar: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 16, height: 44, justifyContent: 'center', width: 44 },
  avatarText: { color: p.primary, fontSize: 13, fontWeight: '800' },
  title: { color: p.text, fontSize: 19, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12.5 },
  close: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  tabs: { backgroundColor: p.surfaceSecondary, borderRadius: 14, flexDirection: 'row', gap: 4, padding: 4 },
  tab: { alignItems: 'center', borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 40 },
  tabOn: { backgroundColor: p.primary },
  tabText: { color: p.textMuted, fontSize: 13.5, fontWeight: '800' },
  card: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 4, padding: 14 },
  k: { color: p.textMuted, fontSize: 12.5 },
  big: { fontSize: 32, fontWeight: '800' },
  track: { backgroundColor: p.border, borderRadius: 4, height: 7, marginTop: 4, overflow: 'hidden' },
  fill: { borderRadius: 4, height: '100%' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, flex: 1, gap: 2, minWidth: 0, padding: 10, ...cardLook(1) },
  tileV: { color: p.text, fontSize: 17, fontWeight: '800' },
  row: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 56, padding: 11 },
  rowT: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  chip: { fontSize: 12, fontWeight: '800' },
  linkBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  linkText: { color: p.primary, fontSize: 14, fontWeight: '800' },
  lock: { backgroundColor: p.warningContainer, borderRadius: 16, gap: 2, padding: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  act: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 16, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 52 },
  actText: { color: p.text, fontSize: 13, fontWeight: '700', textAlign: 'center' },
});
