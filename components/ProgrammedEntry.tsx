import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { activePalette as p } from '@/utils/activePalette';
import { countdownText, currentPoint, pointStates, type EntryPresentation, type Point } from '@/utils/programmedEntry';

export const slotLabel = (time: string) => {
  const h = Number(time.slice(0, 2));
  return h < 11 ? 'Matin' : h < 14 ? 'Midi' : h < 18 ? 'Après-midi' : 'Soir';
};

/**
 * Saisie programmée : des heures fixes. Le pointage le plus proche affiche son compte à rebours (ou son retard),
 * les autres sont grisés tant que ce n'est pas leur moment. Trois présentations : cartes (A), frise (B), grand bouton (C).
 */
export function ProgrammedEntry({
  times, doneTimes, presentation, openMin, toleranceMin, amountOf, unit, busy, onPick, onEdit,
}: {
  times: string[]; doneTimes: ReadonlySet<string>; presentation: EntryPresentation; openMin: number; toleranceMin: number;
  /** Montant de chaque pointage (valeur simple) ; absent pour l'exécution. */
  amountOf?: (time: string) => number; unit?: string; busy?: boolean;
  onPick: (time: string) => void; onEdit?: (time: string) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(t); }, []);
  const pts = useMemo(() => pointStates(times, doneTimes, now, { openMin, toleranceMin }), [times, doneTimes, now, openMin, toleranceMin]);
  const cur = currentPoint(pts);
  const next = pts.find((x) => x.state === 'upcoming');
  const doneN = pts.filter((x) => x.state === 'done').length;
  const sumAll = amountOf ? times.reduce((s, t) => s + amountOf(t), 0) : times.length;
  const sumDone = amountOf ? pts.filter((x) => x.state === 'done').reduce((s, x) => s + amountOf(x.time), 0) : doneN;
  const amt = (t: string) => (amountOf ? `${amountOf(t)}` : '');
  const lateTone = p.warning;

  const headline = cur
    ? cur.state === 'late' ? `${slotLabel(cur.time)} · ${cur.time} · en retard de ${cur.lateMin} min`
      : cur.lateMin > 0 ? `${slotLabel(cur.time)} · ${cur.time} · +${cur.lateMin} min (toléré)`
        : `Prochain : ${cur.time} · dans ${countdownText(cur.minutesTo)}`
    : next ? `Prochain pointage à ${next.time}` : doneN === pts.length ? 'Tout est pointé aujourd’hui' : 'Plus de pointage ouvert';
  const buttonText = cur
    ? cur.state === 'late' ? 'Pointer maintenant' : amountOf ? `Pointer +${amountOf(cur.time)}` : `Pointer ${slotLabel(cur.time).toLowerCase()}`
    : 'Rien à pointer pour le moment';

  const cell = (x: Point) => {
    const done = x.state === 'done';
    const isCur = x.current;
    const tone = x.state === 'late' ? lateTone : p.primary;
    const main = done ? `✓ ${amt(x.time) || 'Fait'}`
      : isCur ? (x.state === 'late' ? `+${x.lateMin} min` : countdownText(x.minutesTo))
        : x.state === 'missed' ? 'Manqué' : amountOf ? amt(x.time) : '—';
    const sub = done ? 'pointé' : isCur ? (x.state === 'late' ? 'retard signalé' : x.lateMin > 0 ? 'retard toléré' : 'avant l’heure')
      : x.state === 'upcoming' ? `s’ouvre à ${x.opensAt}` : x.state === 'missed' ? 'non pointé' : '';
    return (
      <Pressable key={x.time} accessibilityRole="button" accessibilityLabel={`${slotLabel(x.time)} ${x.time}`}
        disabled={!isCur || busy} onPress={() => onPick(x.time)} onLongPress={() => onEdit?.(x.time)}
        style={[st.tile, done && { backgroundColor: p.surfaceSecondary }, isCur && { borderColor: tone, borderWidth: 2 }, !done && !isCur && { opacity: 0.42 }]}>
        <Text style={st.k}>{`${slotLabel(x.time).toUpperCase()} · ${x.time}`}</Text>
        <Text style={[st.v, x.state === 'late' && { color: lateTone }]} numberOfLines={1}>{main}</Text>
        <Text style={st.sub} numberOfLines={1}>{sub}</Text>
      </Pressable>
    );
  };

  const header = (
    <View style={st.head}>
      <Ring value={sumDone} total={sumAll} label={`${doneN}/${pts.length}`} sub={amountOf ? `${sumDone} sur ${sumAll}` : 'pointés'} />
      <View style={{ flex: 1 }}>
        <Text style={[st.headline, cur?.state === 'late' && { color: lateTone }]}>{headline}</Text>
        <Text style={st.muted}>{`Chaque pointage s’ouvre ${openMin} min avant son heure.`}</Text>
      </View>
    </View>
  );
  const action = (
    <Pressable accessibilityRole="button" disabled={!cur || busy} onPress={() => cur && onPick(cur.time)}
      style={[st.action, { backgroundColor: cur?.state === 'late' ? lateTone : p.primary }, (!cur || busy) && { opacity: 0.4 }]}>
      <Text style={st.actionText}>{buttonText}</Text>
    </Pressable>
  );

  if (presentation === 'timeline') {
    return (
      <View style={{ gap: 12 }}>
        <View style={st.line}>
          {pts.map((x) => {
            const done = x.state === 'done';
            const isCur = x.current;
            return (
              <View key={x.time} style={[st.event, !done && !isCur && { opacity: 0.42 }]}>
                <View style={[st.dot, done ? { backgroundColor: p.success, borderColor: p.success } : isCur ? { borderColor: x.state === 'late' ? lateTone : p.primary, borderWidth: 3 } : null]} />
                <View style={{ flex: 1 }}>
                  <Text style={st.evTitle}>{`${x.time} · ${slotLabel(x.time)}${amountOf ? ` · ${amt(x.time)}${unit ? ` ${unit}` : ''}` : ''}`}{done ? '  ✓ Fait' : x.state === 'missed' ? '  · manqué' : ''}</Text>
                  {x.state === 'upcoming' ? <Text style={st.muted}>{`s’ouvre à ${x.opensAt}`}</Text> : null}
                  {isCur ? (
                    <View style={[st.cur, x.state === 'late' && { borderColor: lateTone }]}>
                      <Text style={[st.curTitle, x.state === 'late' && { color: lateTone }]}>
                        {x.state === 'late' ? `En retard de ${x.lateMin} min` : x.lateMin > 0 ? `+${x.lateMin} min (toléré)` : `Dans ${countdownText(x.minutesTo)}`}
                      </Text>
                      {x.state === 'late' ? <Text style={st.muted}>Le retard est signalé dans le rapport. Tu peux pointer maintenant.</Text> : null}
                      <Pressable accessibilityRole="button" disabled={busy} onPress={() => onPick(x.time)} onLongPress={() => onEdit?.(x.time)}
                        style={[st.action, { backgroundColor: x.state === 'late' ? lateTone : p.primary }]}>
                        <Text style={st.actionText}>{x.state === 'late' ? 'Pointer maintenant' : amountOf ? `Pointer +${amt(x.time)}` : 'Pointer'}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  if (presentation === 'button') {
    const tone = cur?.state === 'late' ? lateTone : p.primary;
    return (
      <View style={{ gap: 12 }}>
        <Pressable accessibilityRole="button" disabled={!cur || busy} onPress={() => cur && onPick(cur.time)} onLongPress={() => cur && onEdit?.(cur.time)}
          style={[st.big, { backgroundColor: cur ? tone : p.surfaceSecondary }, !cur && { opacity: 0.6 }]}>
          <Text style={st.bigK}>{cur ? `${slotLabel(cur.time).toUpperCase()} · ${cur.time}` : 'AUCUN POINTAGE OUVERT'}</Text>
          <Text style={st.bigV}>{cur ? (cur.state === 'late' ? `+${cur.lateMin} min` : countdownText(cur.minutesTo)) : next ? next.opensAt : '✓'}</Text>
          <Text style={st.bigS}>{cur ? (cur.state === 'late' ? 'En retard · toucher pour pointer' : 'Toucher pour pointer') : next ? 'prochaine ouverture' : 'tout est pointé'}</Text>
        </Pressable>
        <Text style={[st.muted, { textAlign: 'center' }]}>{cur ? `Pointer avant l’heure est possible dès ${cur.opensAt}.` : ' '}</Text>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          {pts.map((x) => (
            <View key={x.time} style={[st.chip, x.current && { borderColor: p.primary, borderWidth: 2 }, !x.current && x.state !== 'done' && { opacity: 0.42 }]}>
              <Text style={st.chipT}>{x.time}</Text>
              <Text style={st.chipS}>{x.state === 'done' ? '✓ fait' : x.current ? 'prochain' : x.state === 'missed' ? 'manqué' : x.opensAt}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      {header}
      <View style={st.grid}>{pts.map(cell)}</View>
      {cur?.state === 'late' ? <Text style={[st.muted, { color: lateTone }]}>Le retard est signalé dans le rapport.</Text> : null}
      {action}
    </View>
  );
}

function Ring({ value, total, label, sub }: { value: number; total: number; label: string; sub: string }) {
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  const c = 2 * Math.PI * 40;
  return (
    <View style={{ alignItems: 'center', height: 74, justifyContent: 'center', width: 74 }}>
      <Svg width={74} height={74} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={40} stroke={p.surfaceSecondary} strokeWidth={11} fill="none" />
        <Circle cx={50} cy={50} r={40} stroke={p.primary} strokeWidth={11} strokeLinecap="round" fill="none" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 50 50)" />
      </Svg>
      <View style={{ alignItems: 'center', position: 'absolute' }}>
        <Text style={{ color: p.text, fontSize: 17, fontWeight: '800' }}>{label}</Text>
        <Text style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '700' }}>{sub}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  head: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  headline: { color: p.text, fontSize: 15, fontWeight: '800', lineHeight: 19 },
  muted: { color: p.textMuted, fontSize: 12, fontWeight: '600', lineHeight: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { backgroundColor: p.background, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexBasis: '47%', flexGrow: 1, gap: 2, minHeight: 74, padding: 10 },
  k: { color: p.textMuted, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  v: { color: p.text, fontSize: 17, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 11.5, fontWeight: '700' },
  action: { alignItems: 'center', borderRadius: 13, justifyContent: 'center', minHeight: 48 },
  actionText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
  line: { borderLeftColor: p.border, borderLeftWidth: 2, gap: 12, marginLeft: 6, paddingLeft: 14 },
  event: { alignItems: 'flex-start', flexDirection: 'row', gap: 12 },
  dot: { backgroundColor: p.background, borderColor: p.border, borderRadius: 99, borderWidth: 2, height: 14, marginLeft: -22, marginTop: 3, width: 14 },
  evTitle: { color: p.text, fontSize: 15, fontWeight: '800' },
  cur: { backgroundColor: p.surfaceSecondary, borderColor: p.primary, borderRadius: 12, borderWidth: 1.5, gap: 7, marginTop: 6, padding: 10 },
  curTitle: { color: p.primary, fontSize: 14, fontWeight: '800' },
  big: { alignItems: 'center', alignSelf: 'center', borderRadius: 999, height: 176, justifyContent: 'center', width: 176 },
  bigK: { color: p.primaryText, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  bigV: { color: p.primaryText, fontSize: 34, fontWeight: '800' },
  bigS: { color: p.primaryText, fontSize: 12.5, fontWeight: '800', paddingHorizontal: 12, textAlign: 'center' },
  chip: { alignItems: 'center', backgroundColor: p.background, borderColor: p.border, borderRadius: 11, borderWidth: 1, flex: 1, paddingVertical: 8 },
  chipT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  chipS: { color: p.textMuted, fontSize: 11, fontWeight: '700' },
});
