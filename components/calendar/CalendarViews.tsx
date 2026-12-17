import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette as p } from '@/utils/activePalette';
import { dateKeyToDate, todayKey } from '@/utils/date';
import type { CalendarOccurrence, CalendarRange } from '@/utils/lingCalendar';
import type { Task } from '@/utils/types';

export type Tone = 'ok' | 'run' | 'late' | 'todo';
const GOOD = '#2E8B57';
const BAD = '#C23B4E';
export const TONES: Record<Tone, { bg: string; border: string; fg: string }> = {
  ok: { bg: 'rgba(46,139,87,0.13)', border: 'rgba(46,139,87,0.35)', fg: GOOD },
  run: { bg: 'rgba(201,138,16,0.15)', border: 'rgba(201,138,16,0.42)', fg: p.primary },
  late: { bg: 'rgba(194,59,78,0.12)', border: 'rgba(194,59,78,0.35)', fg: BAD },
  todo: { bg: p.surface, border: p.border, fg: p.text },
};

const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const minutesOf = (t?: string) => (t && /^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

/** Couleur d'une occurrence : fait, manquée / en retard, ou à venir. */
export function occurrenceTone(o: CalendarOccurrence): Tone {
  if (o.state === 'done') return 'ok';
  if (o.state === 'not_done') return 'late';
  const today = todayKey();
  if (o.date < today) return 'late';
  if (o.date === today) { const m = minutesOf(o.time); if (m != null && m < nowMinutes()) return 'late'; }
  return 'todo';
}

/** Couleur d'un ensemble d'occurrences (une Ling, un jour). */
export function groupTone(rows: readonly CalendarOccurrence[]): Tone {
  const counted = rows.filter((r) => r.state !== 'cancelled');
  if (!counted.length) return 'todo';
  const done = counted.filter((r) => r.state === 'done').length;
  if (done === counted.length) return 'ok';
  const late = counted.some((r) => occurrenceTone(r) === 'late');
  if (done === 0) return late ? 'late' : 'todo';
  const ratio = done / counted.length;
  return late && ratio < 0.5 ? 'late' : 'run';
}

const stateWord = (o: CalendarOccurrence) => {
  const t = occurrenceTone(o);
  return t === 'ok' ? 'Fait' : t === 'late' ? (o.state === 'not_done' ? 'Non faite' : 'En retard') : o.date === todayKey() ? 'À faire' : 'À venir';
};
const pillWord = (tone: Tone) => (tone === 'ok' ? 'Fait' : tone === 'run' ? 'En cours' : tone === 'late' ? 'En retard' : 'À venir');

const counted = (rows: readonly CalendarOccurrence[]) => rows.filter((r) => r.state !== 'cancelled');
const doneOf = (rows: readonly CalendarOccurrence[]) => rows.filter((r) => r.state === 'done').length;

function Occ({ a, b, tone, size = 24 }: { a: number; b: number; tone: Tone; size?: number }) {
  return (
    <View style={s.occ}>
      <Text style={[s.occBig, { color: TONES[tone].fg, fontSize: size }]}>{a}/{b}</Text>
      <Text style={s.occSmall}>occurrences</Text>
    </View>
  );
}

/** Jour, compact : une carte colorée par Ling avec le nombre d'occurrences en exergue. */
export function DayCards({ groups, onOpen }: { groups: { task: Task; occurrences: CalendarOccurrence[] }[]; onOpen: (rows: CalendarOccurrence[]) => void }) {
  return (
    <View style={{ gap: 8 }}>
      {groups.map((g) => {
        const rows = counted(g.occurrences);
        const tone = groupTone(g.occurrences);
        const t = TONES[tone];
        const first = g.occurrences.find((o) => o.time)?.time;
        return (
          <Pressable key={g.task.id} accessibilityRole="button" accessibilityLabel={`${g.task.title}, ${doneOf(rows)} sur ${rows.length}`} onPress={() => onOpen(g.occurrences)}
            style={[s.card, { backgroundColor: t.bg, borderColor: t.border }]}>
            <View style={[s.stripe, { backgroundColor: tone === 'todo' ? p.border : t.fg }]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={s.titleRow}>
                <Text numberOfLines={1} style={s.cardTitle}>{g.task.title}</Text>
                <View style={[s.pill, { backgroundColor: tone === 'todo' ? p.surfaceSecondary : t.border }]}><Text style={[s.pillText, { color: tone === 'todo' ? p.textSecondary : t.fg }]}>{pillWord(tone)}</Text></View>
              </View>
              <Text numberOfLines={1} style={s.cardSub}>{first ?? 'Sans heure'}{rows.length > 1 ? ` · ${rows.length} par jour` : ''}</Text>
            </View>
            <Occ a={doneOf(rows)} b={rows.length} tone={tone} />
          </Pressable>
        );
      })}
    </View>
  );
}

const period = (o: CalendarOccurrence) => {
  const m = minutesOf(o.time);
  if (m == null) return 'Sans heure';
  return m < 720 ? 'Matin' : m < 1080 ? 'Après-midi' : 'Soir';
};

/** Jour, détaillé : chaque occurrence, par moment de la journée. */
export function DayDetail({ rows, onOpen }: { rows: CalendarOccurrence[]; onOpen: (rows: CalendarOccurrence[]) => void }) {
  const order = ['Matin', 'Après-midi', 'Soir', 'Sans heure'];
  const perTask = new Map<string, number>();
  rows.forEach((r) => perTask.set(r.task.id, (perTask.get(r.task.id) ?? 0) + 1));
  return (
    <View style={{ gap: 5 }}>
      {order.map((name) => {
        const part = rows.filter((r) => period(r) === name).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
        if (!part.length) return null;
        return (
          <View key={name} style={{ gap: 5 }}>
            <Text style={s.group}>{name}</Text>
            {part.map((o) => {
              const tone = occurrenceTone(o);
              const t = TONES[tone];
              const n = perTask.get(o.task.id) ?? 1;
              return (
                <Pressable key={o.id} accessibilityRole="button" onPress={() => onOpen([o])} style={[s.occRow, { backgroundColor: t.bg, borderColor: t.border }]}>
                  <Text style={s.time}>{o.time ?? '—'}</Text>
                  <View style={[s.icon, { backgroundColor: tone === 'todo' ? p.border : t.fg }]}>
                    <Ionicons name={tone === 'ok' ? 'checkmark' : tone === 'late' ? 'alert' : tone === 'run' ? 'time' : 'ellipse-outline'} size={13} color="#fff" />
                  </View>
                  <Text numberOfLines={1} style={s.occName}>{o.task.title}</Text>
                  {n > 1 ? <View style={s.tag}><Text style={s.tagText}>×{n}</Text></View> : null}
                  <Text style={[s.occState, { color: t.fg }]}>{stateWord(o)}</Text>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const DAY_NAMES = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];

/** Semaine : une ligne par jour, un segment par occurrence. */
export function WeekRows({ from, rows, onDay }: { from: string; rows: CalendarOccurrence[]; onDay: (date: string) => void }) {
  const today = todayKey();
  const days = Array.from({ length: 7 }, (_, i) => { const d = dateKeyToDate(from); d.setDate(d.getDate() + i); return d; });
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return (
    <View style={{ gap: 8 }}>
      {days.map((d) => {
        const date = key(d);
        const all = counted(rows.filter((r) => r.date === date));
        const tone = all.length ? groupTone(all) : 'todo';
        const t = TONES[tone];
        const done = doneOf(all);
        const missed = all.filter((r) => occurrenceTone(r) === 'late').length;
        return (
          <Pressable key={date} accessibilityRole="button" accessibilityLabel={`${DAY_NAMES[d.getDay()]} ${d.getDate()}, ${done} sur ${all.length}`} onPress={() => onDay(date)}
            style={[s.week, { backgroundColor: t.bg, borderColor: date === today ? p.primary : t.border, borderWidth: date === today ? 2 : 1 }]}>
            <View style={{ width: 52 }}>
              <Text style={s.weekDay}>{DAY_NAMES[d.getDay()]}</Text>
              <Text style={s.weekDate}>{d.getDate()} {d.toLocaleDateString('fr-FR', { month: 'short' })}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={s.segs}>
                {all.length ? all.map((o) => {
                  const ot = occurrenceTone(o);
                  return <View key={o.id} style={[s.seg, { backgroundColor: ot === 'ok' ? GOOD : ot === 'late' ? BAD : p.border }]} />;
                }) : <View style={[s.seg, { backgroundColor: p.border, opacity: 0.5 }]} />}
              </View>
              <Text style={s.weekNote}>{!all.length ? 'Rien de prévu' : done === all.length ? 'Tout est fait' : missed ? `${missed} manquée(s)` : date === today ? 'En cours' : 'À venir'}</Text>
            </View>
            <Occ a={done} b={all.length} tone={tone} size={24} />
            <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Mois : grille colorée, le nombre d'occurrences faites en exergue. */
/** Numéro de semaine (la semaine commence le lundi ; la semaine 1 contient le 4 janvier). */
export function weekNumberOf(dateKey: string) {
  const d = dateKeyToDate(dateKey);
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  const thursday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 3);
  const jan1 = new Date(thursday.getFullYear(), 0, 1);
  return 1 + Math.floor((thursday.getTime() - jan1.getTime()) / 86400000 / 7);
}

export function MonthGrid({ from, through, rows, onDay, onWeek }: { from: string; through: string; rows: CalendarOccurrence[]; onDay: (date: string) => void; onWeek?: (date: string) => void }) {
  const today = todayKey();
  const first = dateKeyToDate(from);
  const offset = (first.getDay() + 6) % 7;
  const total = dateKeyToDate(through).getDate();
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= total; d++) cells.push(`${from.slice(0, 8)}${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <View style={{ gap: 5 }}>
      <View style={s.mRow}>{onWeek ? <Text style={s.mWeekHead}>Sem.</Text> : null}{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => <Text key={i} style={s.mHead}>{l}</Text>)}</View>
      {weeks.map((w, i) => (
        <View key={i} style={s.mRow}>
          {onWeek ? (() => {
            const anchor = w.find(Boolean) as string;
            return (
              <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir la semaine ${weekNumberOf(anchor)}`} onPress={() => onWeek(anchor)} style={s.mWeek}>
                <Text style={s.mWeekText}>S{weekNumberOf(anchor)}</Text>
              </Pressable>
            );
          })() : null}
          {w.map((date, j) => {
            if (!date) return <View key={j} style={s.mCell} />;
            const all = counted(rows.filter((r) => r.date === date));
            const done = doneOf(all);
            let tone: Tone = 'todo';
            if (all.length) {
              if (date > today) tone = 'todo';
              else { const r = done / all.length; tone = r >= 0.8 ? 'ok' : r >= 0.5 ? 'run' : date === today && done === 0 ? 'todo' : 'late'; }
            }
            const t = TONES[tone];
            const future = date > today || (date === today && tone === 'todo');
            return (
              <Pressable key={j} accessibilityRole="button" accessibilityLabel={`${Number(date.slice(8))}, ${done} sur ${all.length}`} onPress={() => onDay(date)}
                style={[s.mCell, s.mBox, { backgroundColor: t.bg, borderColor: date === today ? p.primary : t.border, borderWidth: date === today ? 2 : 1 }]}>
                <Text style={s.mNum}>{Number(date.slice(8))}</Text>
                <Text style={[s.mBig, { color: t.fg }]}>{all.length ? (future ? all.length : done) : '·'}</Text>
                <Text style={s.mSmall}>{all.length ? (future ? 'prévues' : `/${all.length}`) : ''}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={s.legend}>
        {([['≥ 80 %', GOOD], ['50 – 80 %', p.primary], ['< 50 %', BAD], ['à venir', p.border]] as const).map(([l, c]) => (
          <View key={l} style={s.legendItem}><View style={[s.legendDot, { backgroundColor: c }]} /><Text style={s.legendText}>{l}</Text></View>
        ))}
      </View>
    </View>
  );
}

export const periodLabel = (date: string, range: CalendarRange, from: string, through: string) => {
  const d = dateKeyToDate(date);
  if (range === 'day') return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^./, (c) => c.toUpperCase());
  if (range === 'month') return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
  const start = dateKeyToDate(from);
  const week = weekNumberOf(from);
  return `Semaine ${week} · ${start.getDate()}–${dateKeyToDate(through).getDate()} ${dateKeyToDate(through).toLocaleDateString('fr-FR', { month: 'short' })}`;
};

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, paddingVertical: 10, paddingRight: 12, paddingLeft: 16, overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { color: p.text, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  cardSub: { color: p.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 },
  pill: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontSize: 12, fontWeight: '800' },
  occ: { alignItems: 'center', minWidth: 62 },
  occBig: { fontWeight: '800', letterSpacing: -1 },
  occSmall: { color: p.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  group: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 8 },
  occRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, paddingVertical: 9, paddingHorizontal: 12 },
  time: { color: p.text, fontWeight: '800', fontSize: 12.5, width: 42 },
  icon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  occName: { flex: 1, color: p.text, fontWeight: '700', fontSize: 13.5 },
  occState: { fontWeight: '800', fontSize: 12.5 },
  tag: { backgroundColor: p.text, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 },
  tagText: { color: p.background, fontSize: 12, fontWeight: '800' },
  week: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  weekDay: { color: p.text, fontWeight: '800', fontSize: 13 },
  weekDate: { color: p.textSecondary, fontSize: 12, fontWeight: '600' },
  segs: { flexDirection: 'row', gap: 3, marginBottom: 5 },
  seg: { flex: 1, height: 8, borderRadius: 4 },
  weekNote: { color: p.textSecondary, fontSize: 12, fontWeight: '600' },
  mRow: { flexDirection: 'row', gap: 5 },
  mWeekHead: { width: 34, textAlign: 'center', color: p.textMuted, fontSize: 12, fontWeight: '700' },
  mWeek: { width: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: p.surfaceSecondary },
  mWeekText: { color: p.primary, fontSize: 12, fontWeight: '800' },
  mHead: { flex: 1, textAlign: 'center', color: p.textMuted, fontSize: 12, fontWeight: '700' },
  mCell: { flex: 1, aspectRatio: 0.92 },
  mBox: { borderRadius: 11, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  mNum: { color: p.textSecondary, fontSize: 12, fontWeight: '700' },
  mBig: { fontSize: 19, fontWeight: '800', letterSpacing: -0.6 },
  mSmall: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  legend: { flexDirection: 'row', gap: 12, paddingTop: 8, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendText: { color: p.textSecondary, fontSize: 12, fontWeight: '600' },
});
