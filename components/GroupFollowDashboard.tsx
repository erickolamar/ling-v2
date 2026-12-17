import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { OptionGroup, OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { Ring } from '@/components/kit/Ring';
import { cardLook, shape } from '@/components/kit/elevation';

import { activePalette } from '@/utils/activePalette';
import type { DisciplineLevel } from '@/utils/engagementPlan';
import {
  computeGroupFollow,
  type FollowCalc,
  type FollowInput,
  type FollowRow,
  type FollowTone,
  type FollowView,
} from '@/utils/groupFollow';

export const FOLLOW_TONE_COLOR: Record<FollowTone, string> = {
  g: activePalette.success,
  y: activePalette.warning,
  r: activePalette.danger,
  n: activePalette.textMuted,
  f: activePalette.border,
  pre: activePalette.border,
};

const VIEWS: { id: FollowView; label: string }[] = [
  { id: 'day', label: 'Jour' },
  { id: 'week', label: 'Semaine' },
  { id: 'month', label: 'Mois' },
  { id: 'period', label: 'Période' },
];

function Bubble({ tone, current }: { tone: FollowTone; current?: boolean }) {
  const color = FOLLOW_TONE_COLOR[tone];
  const hollow = tone === 'n' || tone === 'pre';
  return (
    <View
      style={[
        styles.bubble,
        hollow
          ? { borderColor: color, borderStyle: tone === 'pre' ? 'dashed' : 'solid', borderWidth: 2 }
          : { backgroundColor: color },
        current && styles.bubbleCurrent,
      ]}
    />
  );
}

export function GroupFollowDashboard({
  title,
  subtitle,
  unit,
  data,
  level,
  calc,
  onBack,
  onOpenGroup,
  onOpenMember,
  onExecute,
}: {
  title: string;
  subtitle: string;
  unit: string;
  data: Omit<FollowInput, 'level' | 'calc'>;
  /** Niveau de suivi du plan d'engagement de la Ling (Libre / Vigilant / Rigoureux). */
  level?: DisciplineLevel;
  calc?: FollowCalc;
  onBack?: () => void;
  onOpenGroup?: () => void;
  onOpenMember?: (memberId: string) => void;
  onExecute?: () => void;
}) {
  const [view, setView] = useState<FollowView>('day');
  const [display, setDisplay] = useState<'bubbles' | 'bars'>('bubbles');
  const [open, setOpen] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const lv = level ?? 'vigilant';
  const result = useMemo(() => computeGroupFollow({ ...data, level: lv, calc }, view), [data, lv, calc, view]);
  const s = result.summary;
  const toneText = FOLLOW_TONE_COLOR[s.tone];

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.root}>
      <ScreenBar title={title} subtitle={subtitle} onBack={onBack} pill={VIEWS.find((v) => v.id === view)?.label} onOptions={() => setMenu(true)} />

      <View style={[styles.card, cardLook(2)]}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.big}>{s.completionPct} %</Text>
            <Text style={styles.muted}>Objectif collectif : {s.objective} {unit}</Text>
            <Text style={styles.muted}>Total : {s.real} / {s.objective}</Text>
          </View>
          <Ring value={s.completionPct} size={96} stroke={9} caption="atteint" />
        </View>
      </View>

      <View style={styles.twoCols}>
        {lv === 'libre' ? (
          <>
            <View style={[styles.card, styles.half]}>
              <Text style={styles.cardLabel}>Reste à réaliser</Text>
              <Text style={styles.value}>{s.remaining}</Text>
              <Text style={styles.muted}>sur {s.objective}</Text>
            </View>
            <View style={[styles.card, styles.half]}>
              <Text style={styles.cardLabel}>Temps restant</Text>
              <Text style={styles.value}>{s.daysLeft} j</Text>
              <Text style={styles.muted}>jusqu’à la fin prévue</Text>
            </View>
          </>
        ) : (
          <>
            <View style={[styles.card, styles.half]}>
              <Text style={styles.cardLabel}>Rythme</Text>
              <Text style={styles.value}>{s.real}/{s.expected}</Text>
              <Text style={styles.muted}>Attendu : {s.expected}</Text>
            </View>
            <View style={[styles.card, styles.half]}>
              <Text style={styles.cardLabel}>Statut</Text>
              <Text style={[styles.value, { color: toneText }]}>{s.status}</Text>
              <Text style={styles.muted}>
                {calc === 'deadline' && s.open && s.real < s.expected
                  ? 'Bilan à l’échéance'
                  : `Écart : ${s.gap > 0 ? '+' : s.gap < 0 ? '−' : ''}${Math.abs(s.gap)}`}
              </Text>
            </View>
          </>
        )}
      </View>

      <View style={styles.membersHead}>
        <Text style={styles.membersTitle}>Membres</Text>
      </View>
      <Text style={styles.sub}>
        {display === 'bars' ? result.scopeText : result.bucketText} · rythme selon l’attendu à date
      </Text>

      {display === 'bubbles' ? (
        <View style={styles.labelsRow}>
          {result.labels.map((label, i) => (
            <View key={`${label.label}-${i}`} style={styles.labelCell}>
              <Text style={styles.labelText}>{label.label}</Text>
              {label.sub ? <Text style={styles.labelSub}>{label.sub}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}

      {result.rows.map((row) => (
        <MemberRow
          display={display}
          expanded={open === row.id}
          key={row.id}
          onPress={() => (onOpenMember ? onOpenMember(row.id) : setOpen(open === row.id ? null : row.id))}
          row={row}
        />
      ))}

      <View style={styles.legend}>
        <LegendItem color={FOLLOW_TONE_COLOR.g} text={result.legend.g} />
        <LegendItem color={FOLLOW_TONE_COLOR.y} text={result.legend.y} />
        <LegendItem color={lv === 'libre' ? FOLLOW_TONE_COLOR.n : FOLLOW_TONE_COLOR.r} hollow={lv === 'libre'} text={result.legend.r} />
        {display === 'bubbles' ? <LegendItem color={FOLLOW_TONE_COLOR.f} text="Futur" /> : null}
        {display === 'bubbles' && result.legend.hasPre ? <LegendItem color={FOLLOW_TONE_COLOR.pre} hollow text="Hors période" /> : null}
      </View>

      {onExecute ? (
        <Pressable onPress={onExecute} style={styles.cta}>
          <Text style={styles.ctaText}>Enregistrer ma réalisation</Text>
        </Pressable>
      ) : null}
      <OptionsSheet onClose={() => setMenu(false)} title="Options du suivi" visible={menu}>
        <OptionGroup label="Période" onChange={(id) => { setView(id); setOpen(null); }} options={VIEWS} value={view} />
        <OptionGroup label="Affichage des membres" onChange={setDisplay} options={[{ id: 'bubbles', label: 'Bulles' }, { id: 'bars', label: 'Barres' }]} value={display} />
        {onOpenGroup ? <OptionLink hint="Membres, invitations, rôles" icon="people-outline" label="Gérer le groupe" onPress={() => { setMenu(false); onOpenGroup(); }} /> : null}
      </OptionsSheet>
    </ScrollView>
  );
}

function LegendItem({ color, text, hollow }: { color: string; text: string; hollow?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, hollow ? { borderColor: color, borderWidth: 2 } : { backgroundColor: color }]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

function MemberRow({ row, display, expanded, onPress }: { row: FollowRow; display: 'bubbles' | 'bars'; expanded: boolean; onPress: () => void }) {
  const color = FOLLOW_TONE_COLOR[row.tone];
  return (
    <Pressable accessibilityLabel={`Détail de ${row.name}`} onPress={onPress} style={styles.member}>
      <View style={styles.memberTop}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{row.initials}</Text></View>
        <View style={styles.memberInfo}>
          <Text numberOfLines={1} style={styles.memberName}>{row.name}</Text>
          <Text style={styles.muted}>{row.real}/{row.target} • {row.progressPct} %</Text>
        </View>
        {display === 'bubbles' ? (
          <View style={styles.bubbles}>
            {row.bubbles.map((b, i) => <Bubble current={b.current} key={i} tone={b.tone} />)}
          </View>
        ) : null}
        <View style={styles.memberStatus}>
          <Text style={[styles.statusText, { color }]}>{row.status}</Text>
          <Text style={styles.muted}>Rythme {row.rhythmPct ?? 0}/100</Text>
        </View>
      </View>
      {display === 'bars' ? (
        <View style={styles.track}>
          <View style={[styles.fill, { backgroundColor: color, width: `${Math.min(100, row.progressPct)}%` }]} />
        </View>
      ) : null}
      {expanded ? (
        <View style={styles.detail}>
          {row.bubbles.map((b, i) => (
            <View key={i} style={styles.detailRow}>
              <Bubble tone={b.tone} />
              <Text style={styles.detailText}>{b.title}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

const p = activePalette;
const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  content: { gap: 10, padding: 12, paddingBottom: 40 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  iconButton: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  headerText: { flex: 1, minWidth: 0, paddingLeft: 4 },
  title: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: p.textMuted, fontSize: 13 },
  periodPill: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, flexDirection: 'row', gap: 4, minHeight: 36, paddingHorizontal: 12 },
  periodText: { color: p.primary, fontSize: 13.5, fontWeight: '800' },
  scrim: { backgroundColor: p.scrim, flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: shape.sheet, borderTopRightRadius: shape.sheet, gap: 10, padding: 20, paddingBottom: 28 },
  grab: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, marginBottom: 6, width: 42 },
  sheetTitle: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  sheetLabel: { color: p.textMuted, fontSize: 12.5, fontWeight: '700', letterSpacing: 0.6, marginTop: 6, textTransform: 'uppercase' },
  optRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 99, justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  optOn: { backgroundColor: p.primary },
  optText: { color: p.text, fontSize: 14.5, fontWeight: '700' },
  optTextOn: { color: p.primaryText },
  sheetLink: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 48 },
  sheetLinkText: { color: p.primary, fontSize: 15.5, fontWeight: '800' },
  sheetDone: { alignItems: 'center', backgroundColor: p.primary, borderRadius: shape.control, justifyContent: 'center', marginTop: 6, minHeight: 50 },
  sheetDoneText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: shape.card, borderWidth: StyleSheet.hairlineWidth, gap: 6, padding: 14 },
  lingTitle: { color: p.gold, fontSize: 14, fontWeight: '700' },
  heroRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  big: { color: p.text, fontSize: 34, fontWeight: '800' },
  ringBox: { alignItems: 'center', borderColor: p.primary, borderRadius: 52, borderWidth: 7, height: 104, justifyContent: 'center', width: 104 },
  ringValue: { color: p.text, fontSize: 26, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 13 },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 9, height: 8, overflow: 'hidden' },
  fill: { backgroundColor: p.primary, borderRadius: 9, height: '100%' },
  twoCols: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  cardLabel: { color: p.textSecondary, fontSize: 14 },
  value: { color: p.text, fontSize: 25, fontWeight: '800' },
  segment: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 2, padding: 3 },
  segmentItem: { alignItems: 'center', borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 44 },
  segmentActive: { backgroundColor: p.surfaceElevated },
  segmentText: { color: p.text, fontSize: 15 },
  segmentTextActive: { fontWeight: '800' },
  membersHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  membersTitle: { color: p.gold, fontSize: 20, fontWeight: '800' },
  switch: { alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 44, paddingHorizontal: 8 },
  switchText: { color: p.primary, fontSize: 14, fontWeight: '700' },
  sub: { color: p.textMuted, fontSize: 12.5, marginTop: -6 },
  labelsRow: { flexDirection: 'row', paddingLeft: 118, paddingRight: 92 },
  labelCell: { alignItems: 'center', flex: 1 },
  labelText: { color: p.textMuted, fontSize: 12 },
  labelSub: { color: p.textMuted, fontSize: 12, opacity: 0.75 },
  member: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 8, minHeight: 64, padding: 10 },
  memberTop: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  avatar: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 15, height: 30, justifyContent: 'center', width: 30 },
  avatarText: { color: p.text, fontSize: 12, fontWeight: '800' },
  memberInfo: { flex: 1, minWidth: 0 },
  memberName: { color: p.text, fontSize: 13.5, fontWeight: '700' },
  bubbles: { alignItems: 'center', flexDirection: 'row', gap: 4, justifyContent: 'center' },
  bubble: { borderRadius: 7, height: 14, width: 14 },
  bubbleCurrent: { borderColor: p.primary, borderWidth: 2 },
  memberStatus: { alignItems: 'flex-end', minWidth: 78 },
  statusText: { fontSize: 13, fontWeight: '800' },
  detail: { borderTopColor: p.border, borderTopWidth: 1, gap: 6, paddingTop: 8 },
  detailRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  detailText: { color: p.textSecondary, fontSize: 13 },
  legend: { borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', padding: 10 },
  legendItem: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  legendDot: { borderRadius: 7, height: 14, width: 14 },
  legendText: { color: p.textSecondary, fontSize: 12 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 48 },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
