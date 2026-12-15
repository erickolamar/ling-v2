import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import type { Execution, Group, GroupMember, Task } from '@/utils/types';

type Filter = 'day' | 'week' | 'month' | 'period';

const GREEN = '#42D77D';
const ORANGE = '#F5B942';
const RED = '#F0566B';
const GRAY = '#6B7686';

function key(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parse(value: string) {
  return new Date(`${value}T12:00:00`);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function datesBetween(start: string, end: string) {
  const result: string[] = [];
  let cursor = parse(start);
  const last = parse(end);
  let guard = 0;
  while (cursor <= last && guard < 500) {
    result.push(key(cursor));
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return result;
}

function colorFor(value: number, target: number, future = false) {
  if (future) return GRAY;
  if (target <= 0) return value > 0 ? GREEN : RED;
  const ratio = value / target;
  if (ratio >= 1) return GREEN;
  if (ratio >= 0.2) return ORANGE;
  return RED;
}

export function ChronoGroupDashboard({
  task,
  group,
  members,
  executions,
  onBack,
  onOpenGroup,
  onOpenMember,
}: {
  task: Task;
  group: Group;
  members: GroupMember[];
  executions: Execution[];
  onBack: () => void;
  onOpenGroup: () => void;
  onOpenMember: (member: GroupMember) => void;
}) {
  const [filter, setFilter] = useState<Filter>('day');
  const [selected, setSelected] = useState<{
    member: GroupMember;
    value: number;
    percent: number;
    status: string;
    gap: number;
  } | null>(null);
  const today = key(new Date());
  const activeMembers = members.filter((member) => member.status === 'active');
  const taskDays = Math.max(
    1,
    task.valueConfig?.durationDays ??
      datesBetween(task.startDate, task.endDate).length,
  );
  const dailyTarget = Math.max(0, (task.targetValue || 0) / taskDays);

  const range = useMemo(() => {
    if (filter === 'day') return [today];
    if (filter === 'week') {
      const current = parse(today);
      const offset = (current.getDay() + 6) % 7;
      const start = addDays(current, -offset);
      return Array.from({ length: 7 }, (_, index) => key(addDays(start, index)));
    }
    if (filter === 'month') {
      const current = parse(today);
      const start = new Date(current.getFullYear(), current.getMonth(), 1);
      const end = new Date(current.getFullYear(), current.getMonth() + 1, 0);
      return datesBetween(key(start), key(end));
    }
    return datesBetween(group.startDate, group.endDate);
  }, [filter, group.endDate, group.startDate, today]);

  const elapsedDays = range.filter((date) => date <= today).length;
  const intervalTarget = dailyTarget * Math.max(1, range.length);
  const expected = dailyTarget * elapsedDays;
  const groupTarget = intervalTarget * Math.max(1, activeMembers.length);

  const rows = activeMembers
    .map((member) => {
      const memberExecutions = executions.filter(
        (execution) =>
          (execution.ownerId === member.userId ||
            execution.ownerEmail === member.email) &&
          range.includes(execution.date),
      );
      const value = memberExecutions.reduce(
        (sum, execution) => sum + (execution.value ?? 0),
        0,
      );
      const percent =
        intervalTarget > 0
          ? Math.min(100, Math.round((value / intervalTarget) * 100))
          : 0;
      const gap = value - expected;
      const roundedGap = Math.round(gap);
      const status =
        expected <= 0
          ? 'À venir'
          : roundedGap > 0
            ? 'En avance'
            : roundedGap < 0
              ? 'En retard'
              : 'À jour';
      return { member, executions: memberExecutions, value, percent, gap: roundedGap, status };
    })
    .sort((left, right) => right.value - left.value);

  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const programDays = datesBetween(group.startDate, group.endDate);
  const programElapsedDays = programDays.filter((date) => date <= today).length;
  const programExpected =
    dailyTarget * programElapsedDays * Math.max(1, rows.length);
  const programTotal = executions
    .filter(
      (execution) =>
        execution.date >= group.startDate && execution.date <= today,
    )
    .reduce((sum, execution) => sum + (execution.value ?? 0), 0);
  const programTarget =
    group.groupTarget ??
    (task.targetValue || 0) * Math.max(1, rows.length);
  const groupGap = programTotal - programExpected;
  const groupPercent =
    programTarget > 0
      ? Math.min(100, Math.round((programTotal / programTarget) * 100))
      : 0;
  const groupStatus =
    programExpected <= 0
      ? 'À venir'
      : groupGap > 0
        ? 'En avance'
        : groupGap < 0
          ? 'En retard'
          : 'À jour';

  const dotBuckets = (member: GroupMember) => {
    if (filter === 'day') {
      return [
        {
          label: 'Jour',
          value: rows.find((row) => row.member.id === member.id)?.value ?? 0,
          target: dailyTarget,
          future: false,
        },
      ];
    }
    if (filter === 'week') {
      const current = parse(today);
      const offset = (current.getDay() + 6) % 7;
      const start = addDays(current, -offset);
      return Array.from({ length: 7 }, (_, index) => {
        const date = key(addDays(start, index));
        const value = executions
          .filter(
            (execution) =>
              execution.date === date &&
              (execution.ownerId === member.userId ||
                execution.ownerEmail === member.email),
          )
          .reduce((sum, execution) => sum + (execution.value ?? 0), 0);
        return {
          label: date.slice(8),
          value,
          target: dailyTarget,
          future: date > today,
        };
      });
    }
    if (filter === 'month') {
      const chunkSize = Math.ceil(range.length / 4);
      return Array.from({ length: 4 }, (_, index) => {
        const chunk = range.slice(index * chunkSize, (index + 1) * chunkSize);
        if (!chunk.length) {
          return { label: `S${index + 1}`, value: 0, target: 0, future: true };
        }
        const value = chunk.reduce((sum, date) => {
          return (
            sum +
            executions
              .filter(
                (execution) =>
                  execution.date === date &&
                  (execution.ownerId === member.userId ||
                    execution.ownerEmail === member.email),
              )
              .reduce((inner, execution) => inner + (execution.value ?? 0), 0)
          );
        }, 0);
        return {
          label: `S${index + 1}`,
          value,
          target: dailyTarget * chunk.length,
          future: chunk.every((date) => date > today),
        };
      });
    }

    const months = new Map<
      string,
      { value: number; target: number; future: boolean; label: string }
    >();
    range.forEach((date) => {
      const parsed = parse(date);
      const monthKey = date.slice(0, 7);
      const current =
        months.get(monthKey) ?? {
          value: 0,
          target: 0,
          future: true,
          label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(parsed),
        };
      current.target += dailyTarget;
      if (date <= today) current.future = false;
      current.value += executions
        .filter(
          (execution) =>
            execution.date === date &&
            (execution.ownerId === member.userId ||
              execution.ownerEmail === member.email),
        )
        .reduce((sum, execution) => sum + (execution.value ?? 0), 0);
      months.set(monthKey, current);
    });
    return Array.from(months.values()).map((month) => ({
      label: month.label,
      value: month.value,
      target: month.target,
      future: month.future,
    }));
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={24} color={activePalette.onAccent}/>
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle}>Suivi du groupe</Text>
            <Ionicons name="people" size={20} color={GREEN} />
          </View>
          <Text style={styles.headerSubtitle}>ChronoComptage • {group.name}</Text>
        </View>
        <Pressable onPress={onOpenGroup} style={styles.headerButton}>
          <Ionicons name="ellipsis-horizontal" size={22} color={activePalette.onAccent}/>
        </Pressable>
      </View>

      <View style={styles.collectiveCard}>
        <View style={styles.ringWrap}>
          <Svg width={104} height={104}>
            <Circle cx={52} cy={52} r={44} stroke={activePalette.border}strokeWidth={10} fill="none" />
            <Circle
              cx={52}
              cy={52}
              r={44}
              stroke={GREEN}
              strokeWidth={10}
              fill="none"
              strokeDasharray={`${2 * Math.PI * 44}`}
              strokeDashoffset={`${2 * Math.PI * 44 * (1 - groupPercent / 100)}`}
              strokeLinecap="round"
              rotation="-90"
              origin="52, 52"
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={styles.ringValue}>{Math.round(programTotal)}</Text>
            <Text style={styles.ringLabel}>Réalisé</Text>
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.percent}>{groupPercent}%</Text>
          <Text style={styles.collectiveLabel}>Objectif collectif : {Math.round(programTarget)}</Text>
          <Text style={styles.collectiveLabel}>Total : {Math.round(programTotal)} / {Math.round(programTarget)}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${groupPercent}%` }]} />
          </View>
        </View>
      </View>

      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <View style={styles.kpiHeader}>
            <Ionicons name="timer-outline" size={17} color={ORANGE} />
            <Text style={styles.kpiLabel}>Rythme</Text>
          </View>
          <Text style={styles.kpiValue}>{Math.round(programTotal)}/{Math.round(programExpected)}</Text>
          <Text style={styles.kpiMeta}>Attendu : {Math.round(programExpected)}</Text>
        </View>
        <View style={styles.kpiCard}>
          <View style={styles.kpiHeader}>
            <Ionicons name="speedometer-outline" size={17} color={RED} />
            <Text style={styles.kpiLabel}>Statut</Text>
          </View>
          <Text style={[styles.kpiStatus, { color: groupStatus === 'À jour' ? GREEN : groupStatus === 'En avance' ? GREEN : RED }]}>{groupStatus}</Text>
          <Text style={styles.kpiMeta}>Écart : {groupGap > 0 ? '+' : ''}{Math.round(groupGap)}</Text>
        </View>
      </View>

      <View style={styles.filters}>
        {([
          ['day', 'Jour'],
          ['week', 'Semaine'],
          ['month', 'Mois'],
          ['period', 'Période'],
        ] as const).map(([value, label]) => (
          <Pressable
            key={value}
            onPress={() => setFilter(value)}
            style={[styles.filterItem, filter === value && styles.filterActive]}
          >
            <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.membersHeader}>
        <Text style={styles.membersTitle}>Membres</Text>
        <Text style={styles.membersCount}>{rows.length} participants</Text>
      </View>
      <Text style={styles.periodHint}>
        Période simulée • Rythme selon l’attendu à date
      </Text>

      {rows.map((row) => {
        const dots = dotBuckets(row.member);
        return (
          <Pressable key={row.member.id} onPress={() => setSelected(row)} style={styles.memberCard}>
            <View style={styles.memberTop}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(row.member.displayName || row.member.email).slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={styles.memberIdentity}>
                <Text style={styles.memberName} numberOfLines={1}>
                  {row.member.displayName || row.member.email}
                </Text>
                <Text style={styles.memberValues}>
                  {Math.round(row.value)}/{Math.round(intervalTarget)} • {row.percent}%
                </Text>
              </View>

              {group.displayMode === 'buttons' ? (
                filter === 'day' ? (
                  <View style={styles.dayIndicator}>
                    <View style={[styles.dot, { backgroundColor: colorFor(row.value, intervalTarget) }]} />
                    <Text style={styles.dayLabel}>Jour : {Math.round(row.value)}/{Math.round(intervalTarget)}</Text>
                  </View>
                ) : (
                  <View style={styles.weekDots}>
                    {dots.map((dot, index) => (
                      <View
                        key={`${row.member.id}-${index}`}
                        style={[styles.dot, { backgroundColor: colorFor(dot.value, dot.target, dot.future) }]}
                      />
                    ))}
                  </View>
                )
              ) : null}

              <View style={styles.memberStatusBlock}>
                <Text style={[styles.memberStatus, { color: row.status === 'En retard' ? RED : GREEN }]}>
                  {row.status}
                </Text>
                <Text style={styles.memberRhythm}>Rythme {Math.round(row.value)}/{Math.round(expected)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={activePalette.textSecondary}/>
            </View>

            {group.displayMode === 'bars' ? (
              <View style={styles.barRow}>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${row.percent}%`, backgroundColor: colorFor(row.value, intervalTarget) }]} />
                </View>
                <Text style={styles.barMeta}>{row.percent}%</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      <View style={styles.legend}>
        <Legend color={GREEN} label="≥ 100 %" />
        <Legend color={ORANGE} label="20 % – 99 %" />
        <Legend color={RED} label="< 20 % ou 0" />
        <Legend color={GRAY} label="Futur" />
      </View>

      <Modal visible={Boolean(selected)} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setSelected(null)} />
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            {selected ? (
              <>
                <Text style={styles.modalTitle}>{selected.member.displayName || selected.member.email}</Text>
                <Text style={styles.modalMeta}>ChronoComptage · {filter === 'day' ? 'Jour' : filter === 'week' ? 'Semaine' : filter === 'month' ? 'Mois' : 'Période'}</Text>
                <View style={styles.modalStats}>
                  <View style={styles.modalStat}><Text style={styles.modalStatLabel}>Réalisé</Text><Text style={styles.modalStatValue}>{Math.round(selected.value)}</Text></View>
                  <View style={styles.modalStat}><Text style={styles.modalStatLabel}>Cible</Text><Text style={styles.modalStatValue}>{Math.round(intervalTarget)}</Text></View>
                  <View style={styles.modalStat}><Text style={styles.modalStatLabel}>Rythme</Text><Text style={styles.modalStatValue}>{Math.round(selected.value)}/{Math.round(expected)}</Text></View>
                </View>
                <Text style={[styles.modalStatus, { color: selected.status === 'En retard' ? RED : GREEN }]}>{selected.status}</Text>
                <Pressable
                  onPress={() => { const member = selected.member; setSelected(null); onOpenMember(member); }}
                  style={styles.modalAction}
                >
                  <Text style={styles.modalActionText}>Ouvrir la fiche complète</Text>
                </Pressable>
                <Pressable onPress={() => setSelected(null)} style={styles.modalClose}>
                  <Text style={styles.modalCloseText}>Fermer</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 9, paddingBottom: 30, paddingHorizontal: 14, paddingTop: 4 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingBottom: 2 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.onAccent, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  headerTitleRow: { alignItems: "center", flexDirection: "row", gap: 5, justifyContent: "center" },
  memberIdentity: { flex: 1, minWidth: 72 },
  dayIndicator: { alignItems: "center", flexDirection: "row", gap: 5 },
  weekDots: { alignItems: "center", flexDirection: "row", gap: 3 },
  memberStatusBlock: { alignItems: "flex-end", minWidth: 68 },
  headerSubtitle: { color: activePalette.textSecondary, fontSize: 11, marginTop: 1, textAlign: 'center' },
  collectiveCard: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 18, borderWidth: 1, flexDirection: 'row', gap: 14, padding: 13 },
  ringWrap: { alignItems: 'center', height: 104, justifyContent: 'center', width: 104 },
  ringCenter: { alignItems: 'center', position: 'absolute' },
  ringValue: { color: activePalette.onAccent, fontSize: 25, fontWeight: '900' },
  ringLabel: { color: activePalette.textSecondary, fontSize: 10 },
  percent: { color: activePalette.onAccent, fontSize: 31, fontWeight: '900' },
  collectiveLabel: { color: activePalette.textSecondary, fontSize: 11, marginTop: 1 },
  progressTrack: { backgroundColor: activePalette.surface, borderRadius: 99, height: 7, marginTop: 7, overflow: 'hidden' },
  progressFill: { backgroundColor: ORANGE, borderRadius: 99, height: '100%' },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, flex: 1, gap: 2, padding: 11 },
  kpiHeader: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  kpiLabel: { color: activePalette.textSecondary, fontSize: 11 },
  kpiValue: { color: activePalette.onAccent, fontSize: 21, fontWeight: '900', marginTop: 2 },
  kpiStatus: { fontSize: 20, fontWeight: '900', marginTop: 2 },
  kpiMeta: { color: activePalette.textSecondary, fontSize: 9.5 },
  filters: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', padding: 3 },
  filterItem: { alignItems: 'center', borderRadius: 99, flex: 1, paddingVertical: 7 },
  filterActive: { backgroundColor: activePalette.surface},
  filterText: { color: activePalette.textSecondary, fontSize: 10.5, fontWeight: '600' },
  filterTextActive: { color: activePalette.onAccent, fontWeight: '800' },
  membersHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  membersTitle: { color: GREEN, fontSize: 20, fontWeight: '900' },
  membersCount: { color: activePalette.textSecondary, fontSize: 11 },
  periodHint: { color: activePalette.textSecondary, fontSize: 10, marginTop: -5 },
  memberCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, gap: 7, padding: 9 },
  memberTop: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  avatar: { alignItems: 'center', backgroundColor: activePalette.surface, borderRadius: 999, height: 34, justifyContent: 'center', width: 34 },
  avatarText: { color: activePalette.onAccent, fontSize: 10, fontWeight: '800' },
  memberName: { color: activePalette.onAccent, fontSize: 12, fontWeight: '800' },
  memberValues: { color: activePalette.textSecondary, fontSize: 10, marginTop: 1 },
  memberStatus: { fontSize: 9.5, fontWeight: '800' },
  memberRhythm: { color: activePalette.textSecondary, fontSize: 8.5, marginTop: 1 },
  dotsRow: { alignItems: 'center', flexDirection: 'row', gap: 4, paddingLeft: 46 },
  dotItem: { alignItems: 'center', gap: 1 },
  dot: { borderRadius: 999, height: 12, width: 12 },
  dotLabel: { color: activePalette.textSecondary, fontSize: 7 },
  dayLabel: { color: activePalette.onAccent, fontSize: 12, fontWeight: '800', marginLeft: 6 },
  barRow: { alignItems: 'center', flexDirection: 'row', gap: 7, paddingLeft: 46 },
  barTrack: { backgroundColor: activePalette.surface, borderRadius: 99, flex: 1, height: 7, overflow: 'hidden' },
  barFill: { borderRadius: 99, height: '100%' },
  barMeta: { color: activePalette.textSecondary, fontSize: 9 },
  modalOverlay: { flex: 1, justifyContent: "flex-end" },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.62)" },
  modalSheet: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 18 },
  sheetHandle: { alignSelf: "center", backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 12, width: 38 },
  modalTitle: { color: activePalette.onAccent, fontSize: 21, fontWeight: "900" },
  modalMeta: { color: activePalette.textSecondary, fontSize: 10.5, marginTop: 2 },
  modalStats: { flexDirection: "row", gap: 8, marginTop: 12 },
  modalStat: { backgroundColor: activePalette.surface, borderRadius: 10, flex: 1, padding: 9 },
  modalStatLabel: { color: activePalette.textSecondary, fontSize: 9 },
  modalStatValue: { color: activePalette.onAccent, fontSize: 18, fontWeight: "900", marginTop: 2 },
  modalStatus: { fontSize: 16, fontWeight: "900", marginTop: 10 },
  modalAction: { alignItems: "center", backgroundColor: GREEN, borderRadius: 11, height: 46, justifyContent: "center", marginTop: 12 },
  modalActionText: { color: activePalette.primaryText, fontSize: 12, fontWeight: "900" },
  modalClose: { alignItems: "center", borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, height: 42, justifyContent: "center", marginTop: 8 },
  modalCloseText: { color: activePalette.textSecondary, fontSize: 11, fontWeight: "700" },
  legend: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'center', padding: 8 },
  legendItem: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  legendDot: { borderRadius: 999, height: 10, width: 10 },
  legendText: { color: activePalette.textSecondary, fontSize: 8.5 },
});
