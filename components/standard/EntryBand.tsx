import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDaySettings } from '@/components/day/useDaySettings';
import { TONES } from '@/components/standard/ValueBox';
import { activePalette as p } from '@/utils/activePalette';
import { doneAndDue, unitOfTask } from '@/utils/appreciation';
import { formatHumanDate, todayKey } from '@/utils/date';
import { isReading, quantityText, readingFacts, withUnit } from '@/utils/quantityFacts';
import { realisationDays } from '@/utils/realisations';
import type { Execution, Task } from '@/utils/types';
import type { WhereTone } from '@/utils/whereIAm';

export type EntryAmount = { short: string; text: string; tone: WhereTone };

/** Où l'on en est du jour, saisie en cours comprise : « 1/2 », « il te restera 1 repas ». */
export function useEntryAmount(task: Task | null, rows: readonly Execution[], adding: number | null, date = todayKey()): EntryAmount | null {
  const settings = useDaySettings();
  const day = useMemo(() => (task ? realisationDays(task, rows, [date], settings, new Date())[0] : undefined), [task, rows, date, settings]);
  if (!task) return null;
  const unit = unitOfTask(task);
  if (isReading(task)) {
    const last = readingFacts(task, rows);
    return { short: adding != null ? withUnit(adding, unit) : last ? withUnit(last.latest, unit) : '—', tone: 'plain',
      text: last ? `${adding != null ? `Dernier relevé : ${withUnit(last.latest, unit)}` : 'Dernier relevé'}, le ${formatHumanDate(last.date)}` : 'Premier relevé' };
  }
  const { done, due } = doneAndDue(task, rows.filter((row) => row.date === date), day);
  const now = Math.round((done + (adding ?? 0)) * 100) / 100;
  const on = date === todayKey() ? 'aujourd’hui' : 'ce jour-là';
  if (!due) return { short: withUnit(now, unit), tone: 'plain', text: adding ? `Avec cet ajout, ${on}` : `Déjà fait ${on}` };
  const left = Math.round((due - now) * 10) / 10;
  if (left <= 0) return { short: `${quantityText(now)}/${quantityText(due)}`, tone: 'ok', text: left < 0 ? `${withUnit(-left, unit)} de plus que prévu ${on}` : `Objectif du jour atteint` };
  return { short: `${quantityText(now)}/${quantityText(due)}`, tone: now > 0 ? 'warn' : 'plain', text: `${adding ? 'Avec cet ajout, il te restera' : 'Il te reste'} ${withUnit(left, unit)} à faire ${on}` };
}

/** La valeur, en grand, en haut de la fenêtre de saisie. */
export function EntryBand({ amount }: { amount: EntryAmount | null }) {
  if (!amount) return null;
  const tone = TONES[amount.tone];
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${amount.short}. ${amount.text}`} style={[st.band, { backgroundColor: tone.bg, borderColor: amount.tone === 'plain' ? p.border : tone.fg }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[st.value, amount.short.length > 7 && { fontSize: 26, lineHeight: 32 }, { color: tone.fg }]}>{amount.short}</Text>
      <Text style={st.text}>{amount.text}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  band: { alignItems: 'center', borderRadius: 18, borderWidth: 1.5, flexDirection: 'row', gap: 13, marginVertical: 10, paddingHorizontal: 15, paddingVertical: 10 },
  value: { flexShrink: 0, fontSize: 38, fontWeight: '800', lineHeight: 45, maxWidth: '55%' },
  text: { color: p.text, flex: 1, fontSize: 14.5, fontWeight: '700', lineHeight: 20 },
});
