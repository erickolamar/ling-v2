import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { DateSheet } from '@/components/DateSheet';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate, todayKey } from '@/utils/date';
import type { FollowLevel } from '@/utils/followLevel';
import type { RealDay } from '@/utils/realisations';
import type { Execution, Task } from '@/utils/types';
import { whereIAm, type WhereModel, type WhereTone } from '@/utils/whereIAm';
import { useWhereView, WHERE_VIEWS, type WhereView } from '@/utils/whereView';

const TONES: Record<WhereTone, { fg: string; bg: string }> = {
  ok: { fg: p.success, bg: p.successContainer },
  warn: { fg: p.warning, bg: p.warningContainer },
  bad: { fg: p.danger, bg: p.dangerContainer },
  plain: { fg: p.text, bg: p.surfaceSecondary },
};
/** Au-delà, les traits deviennent illisibles : on montre les derniers jours. */
const MAX_MARKS = 30;

/** « Où j'en suis » en widgets, dans l'une des trois présentations au choix. */
export function WhereIAmCard({ task, rows, days, level }: { task: Task; rows: Execution[]; days: readonly RealDay[]; level: FollowLevel }) {
  const { view, set } = useWhereView();
  const [choose, setChoose] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const model = useMemo(() => whereIAm(days, level, todayKey(), task.trackingType), [days, level, task.trackingType]);
  if (!model) return null;
  return (
    <View style={st.card}>
      <DateSheet task={task} date={date} rows={rows} onClose={() => setDate(null)} />
      <OptionsSheet visible={choose} onClose={() => setChoose(false)} title="Présentation">
        <View style={{ gap: 10 }}>
          <View style={st.chips}>
            {WHERE_VIEWS.map((option) => (
              <Press key={option.id} accessibilityRole="button" accessibilityState={{ selected: view === option.id }} onPress={() => set(option.id)} style={[st.chip, view === option.id && st.chipOn]}>
                <Text style={[st.chipT, view === option.id && { color: p.primaryText }]}>{option.label}</Text>
              </Press>
            ))}
          </View>
          <Text style={st.muted}>{WHERE_VIEWS.find((option) => option.id === view)?.hint}. Ce choix vaut pour tous les tableaux de bord.</Text>
          <Body model={model} view={view} />
        </View>
      </OptionsSheet>
      <View style={st.top}>
        <Text style={st.k}>OÙ J’EN SUIS</Text>
        <Press accessibilityRole="button" accessibilityLabel="Changer la présentation" onPress={() => setChoose(true)} style={st.change}>
          <Ionicons name="options-outline" size={18} color={p.primary} />
        </Press>
      </View>
      <Body model={model} view={view} onDay={setDate} />
    </View>
  );
}

function Body({ model, view, onDay }: { model: WhereModel; view: WhereView; onDay?: (date: string) => void }) {
  if (view === 'ring') return <RingView model={model} />;
  if (view === 'strip') return <StripView model={model} />;
  return <DaysView model={model} onDay={onDay} />;
}

function Pill({ model }: { model: WhereModel }) {
  const tone = TONES[model.tone];
  return <View style={[st.pill, { backgroundColor: tone.bg, borderColor: tone.fg }]}><Text style={[st.pillT, { color: tone.fg }]}>{model.pill}</Text></View>;
}

function Tile({ value, label, tone, icon, half }: { half?: boolean; value: string; label: string; tone: { fg: string; bg: string }; icon: 'checkmark' | 'remove' | 'time-outline' }) {
  return (
    <View style={[st.tile, half && st.half, { backgroundColor: tone.bg, borderColor: tone.fg }]}>
      <View style={st.between}><Text style={[st.value, { color: tone.fg }]}>{value}</Text><Ionicons name={icon} size={20} color={tone.fg} /></View>
      <Text style={st.label}>{label}</Text>
    </View>
  );
}

const cleanLabel = (n: number) => `jour${n > 1 ? 's' : ''} sans écart depuis le début`;
const NEXT = { fg: p.primary, bg: p.surfaceSecondary };

function Note({ model }: { model: WhereModel }) {
  return model.note ? <View style={st.note}><Ionicons name="ban-outline" size={16} color={p.textMuted} /><Text style={st.noteT}>{model.note}</Text></View> : null;
}

/** A · une case par jour, avec ce qui s'est passé. */
function DaysView({ model, onDay }: { model: WhereModel; onDay?: (date: string) => void }) {
  return (
    <>
      <Pill model={model} />
      <Text style={st.head}>{model.head}</Text>
      <View style={st.row}>
        {model.last.map((day) => {
          const tone = TONES[day.tone];
          return (
            <Press key={day.date} accessibilityRole="button" accessibilityLabel={`${formatHumanDate(day.date)} : ${day.main} ${day.sub}`} disabled={!onDay} onPress={() => onDay?.(day.date)}
              style={[st.day, { backgroundColor: tone.bg, borderColor: tone.fg }]}>
              <Text style={st.dayL}>{day.label}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[st.dayV, { color: tone.fg }]}>{day.main}</Text>
              <Text style={[st.dayS, { color: tone.fg }]}>{day.sub}</Text>
            </Press>
          );
        })}
      </View>
      <View style={st.row}>
        <Tile half value={String(model.clean)} label={cleanLabel(model.clean)} tone={model.clean ? TONES.ok : TONES.plain} icon={model.clean ? 'checkmark' : 'remove'} />
        <Tile half value={model.next.value} label={model.next.label} tone={NEXT} icon="time-outline" />
      </View>
      <Note model={model} />
    </>
  );
}

const point = (angle: number, radius: number) => `${(80 + radius * Math.cos(angle)).toFixed(2)} ${(80 + radius * Math.sin(angle)).toFixed(2)}`;

/** B · un trait par jour, en cercle ; les écarts ressortent. */
function RingView({ model }: { model: WhereModel }) {
  const marks = model.gaps.slice(-MAX_MARKS);
  const step = (2 * Math.PI) / marks.length;
  const space = marks.length > 1 ? Math.min(0.03, step * 0.12) : 0.01;
  return (
    <>
      <View style={st.ringRow}>
        <View accessible accessibilityLabel={`${model.clean} ${cleanLabel(model.clean)}`} style={st.ring}>
          <Svg width={160} height={160} viewBox="0 0 160 160">
            {marks.map((gap, index) => {
              const from = -Math.PI / 2 + index * step + space, to = -Math.PI / 2 + (index + 1) * step - space;
              return <Path key={index} d={`M${point(from, 62)}A62 62 0 ${to - from > Math.PI ? 1 : 0} 1 ${point(to, 62)}`} fill="none" stroke={gap ? p.danger : p.success} strokeWidth={gap ? 17 : 12} />;
            })}
          </Svg>
          <View style={st.ringIn}><Text style={[st.big, { color: model.clean ? p.success : p.text }]}>{model.clean}</Text><Text style={st.ringT}>{`jour${model.clean > 1 ? 's' : ''} sans écart`}</Text></View>
        </View>
        <View style={st.ringSide}><Pill model={model} /><Text style={st.head}>{model.head}</Text></View>
      </View>
      <View style={[st.tile, st.nextRow, { backgroundColor: NEXT.bg, borderColor: NEXT.fg }]}>
        <Ionicons name="time-outline" size={24} color={NEXT.fg} />
        <Text style={[st.label, { flex: 1 }]}>{model.next.label}</Text>
        <Text style={[st.value, { color: NEXT.fg }]}>{model.next.value}</Text>
      </View>
      {marks.length < model.gaps.length ? <Text style={st.muted}>Le cercle montre les {MAX_MARKS} derniers jours.</Text> : null}
      <Note model={model} />
    </>
  );
}

/** C · l'alerte en grand, puis tous les jours alignés. */
function StripView({ model }: { model: WhereModel }) {
  const marks = model.gaps.slice(-MAX_MARKS);
  const recent = model.gaps.slice(-3).filter(Boolean).length;
  const tone = TONES[model.tone];
  return (
    <>
      <View style={[st.tile, st.nextRow, { backgroundColor: tone.bg, borderColor: tone.fg }]}>
        {recent > 0 && model.tone !== 'plain' ? <Text style={[st.huge, { color: tone.fg }]}>{recent}</Text> : <Ionicons name={model.tone === 'plain' ? 'flag-outline' : 'checkmark'} size={36} color={tone.fg} />}
        <View style={{ flex: 1, gap: 2 }}><Text style={[st.dayS, { color: tone.fg, textAlign: 'left' }]}>{model.pill}</Text><Text style={st.headS}>{model.head}</Text></View>
      </View>
      <View style={[st.tile, { backgroundColor: p.background, borderColor: p.border }]}>
        <View style={st.base}><Text style={[st.value, { color: model.clean ? p.success : p.text }]}>{model.clean}</Text><Text style={[st.label, { flex: 1 }]}>{cleanLabel(model.clean)}</Text></View>
        <View accessible accessibilityLabel={`${marks.length} jours, dont ${marks.filter(Boolean).length} avec un écart`} style={st.strip}>
          {marks.map((gap, index) => <View key={index} style={{ flex: 1, borderRadius: 4, height: index >= marks.length - 3 ? 34 : 24, backgroundColor: gap ? p.danger : p.success }} />)}
        </View>
        <View style={st.between}><Text style={st.muted}>{marks.length < model.gaps.length ? `${MAX_MARKS} derniers jours` : formatHumanDate(model.firstDate)}</Text><Text style={st.muted}>{model.last.length > 1 ? `${model.last.length} derniers jours` : 'Dernier jour'}</Text></View>
      </View>
      <Tile value={model.next.value} label={model.next.label} tone={NEXT} icon="time-outline" />
      <Note model={model} />
    </>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 11, padding: 14 },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: -8, marginTop: -8 },
  k: { color: p.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  change: { alignItems: 'center', height: 44, justifyContent: 'center', marginRight: -12, width: 44 },
  muted: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: p.surfaceSecondary, borderRadius: 999, justifyContent: 'center', minHeight: 44, paddingHorizontal: 15 },
  chipOn: { backgroundColor: p.primary },
  chipT: { color: p.text, fontSize: 14, fontWeight: '800' },
  pill: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 5 },
  pillT: { fontSize: 14, fontWeight: '800' },
  head: { color: p.text, fontSize: 19, fontWeight: '800', lineHeight: 24 },
  headS: { color: p.text, fontSize: 16.5, fontWeight: '800', lineHeight: 21 },
  row: { flexDirection: 'row', gap: 8 },
  between: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  base: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  day: { alignItems: 'center', borderRadius: 16, borderWidth: 1.5, flex: 1, gap: 2, minWidth: 0, paddingHorizontal: 4, paddingVertical: 10 },
  dayL: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
  dayV: { fontSize: 21, fontWeight: '800', lineHeight: 26 },
  dayS: { fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  tile: { borderRadius: 16, borderWidth: 1.5, gap: 4, minWidth: 0, padding: 12 },
  half: { flex: 1 },
  nextRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  value: { fontSize: 28, fontWeight: '800', lineHeight: 33 },
  label: { color: p.text, fontSize: 13.5, fontWeight: '700', lineHeight: 17 },
  big: { fontSize: 38, fontWeight: '800', lineHeight: 42 },
  huge: { fontSize: 44, fontWeight: '800', lineHeight: 48 },
  ringRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  ring: { height: 160, width: 160 },
  ringIn: { alignItems: 'center', bottom: 0, justifyContent: 'center', left: 0, position: 'absolute', right: 0, top: 0 },
  ringT: { color: p.text, fontSize: 12.5, fontWeight: '700', lineHeight: 15, textAlign: 'center', width: 74 },
  ringSide: { flex: 1, gap: 8, minWidth: 0 },
  strip: { alignItems: 'flex-end', flexDirection: 'row', gap: 3, height: 34, marginVertical: 4 },
  note: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  noteT: { color: p.textSecondary, flex: 1, fontSize: 13, fontWeight: '700' },
});
