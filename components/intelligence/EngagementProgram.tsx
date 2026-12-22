import { TimeBubbles } from '@/components/kit/BubbleField';
import { ToleranceChips } from '@/components/ToleranceChips';
import { DEFAULT_TIME_TOLERANCE } from '@/utils/followLevel';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingGlyph } from '@/components/kit/LingGlyph';
import { Press } from '@/components/kit/Press';
import { Box, Chips, Cta, Cta2, Field, Hint, LinkedPair, Row, SheetHeader, Seg, SwitchRow, TextBox } from '@/components/intelligence/engagementUi';
import { activePalette as p } from '@/utils/activePalette';
import { describeRule, type ScheduleRule } from '@/utils/scheduleRules';
import { parseRuleText } from '@/utils/frequencyRules';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { cardLook } from '@/components/kit/elevation';
import {
  ENGAGEMENT_TYPES,
  WEEKDAYS,
  durationBetween,
  durationForOccurrences,
  endDateOf,
  fmtNum,
  occurrencesIn,
  paliersOf,
  parseNum,
  rhythmLabel,
  round2,
  totalOf,
  withType,
  type EngagementDraft,
  type MoreSettings,
  type Rhythm,
  type Weekday,
} from '@/utils/engagementDraft';

type Patch = (next: EngagementDraft) => void;
type Common = { draft: EngagementDraft; onChange: Patch; onClose: () => void; onBack: () => void };

const perLabel = (d: EngagementDraft) =>
  d.rhythm === 'weekly' ? 'semaine' : d.rhythm === 'monthly' ? 'mois' : d.rhythm === 'weekdays' ? 'jour prévu' : 'jour';

export function objectiveSummary(d: EngagementDraft) {
  const u = d.unit ? ` ${d.unit}` : '';
  switch (d.type) {
    case 'execution': return 'Fait / pas fait';
    case 'valeur_simple':
    case 'counter': return d.value ? `${fmtNum(d.value)}${u} par ${perLabel(d)}` : 'À préciser';
    case 'chronometer': return d.value ? `${fmtNum(d.value)} min par ${perLabel(d)}` : 'À préciser';
    case 'chronocompta': return d.value ? `${fmtNum(d.value)} h · ${paliersOf(d)} paliers` : 'À préciser';
    case 'simple': return d.value ? `${fmtNum(d.startValue)} → ${fmtNum(d.value)}${u}` : 'À préciser';
    case 'list_calculated': return d.value ? `${fmtNum(d.value)} ${d.unit || 'FCFA'}` : 'À préciser';
    case 'rechute': return d.startDate === todayKey() ? 'Départ aujourd’hui' : `Départ ${formatHumanDate(d.startDate)}`;
    default: return '';
  }
}
export const daysSummary = (d: EngagementDraft) => `${rhythmLabel(d)} · ${occurrencesIn(d)} fois`;
export const timeSummary = (d: EngagementDraft) => d.time ?? 'Aucun horaire';

/** Modale 2 · Mon programme : une ligne par rubrique, chaque rubrique s'ouvre dans un demi-écran. */
export function ProgramHome({ draft, onClose, onBack, onOpen, onStart, onMore, onAdapt, onRhythm, busy, missing }: {
  draft: EngagementDraft; onClose: () => void; onBack: () => void; onOpen: (v: 'objective' | 'days' | 'time' | 'sessions') => void;
  onStart: () => void; onMore?: () => void; onAdapt?: () => void; onRhythm?: () => void; busy: boolean; missing: string[];
}) {
  return (
    <>
      <SheetHeader title="Mon programme" onBack={onBack} onClose={onClose} step={2} />
      <Text style={styles.sub}>Organisez votre engagement à votre rythme.</Text>
      <Box>
        <Row first glyph="target" title="Mon objectif" value={objectiveSummary(draft)} onPress={() => onOpen('objective')} />
        <Row glyph="days" title="Mes jours" value={daysSummary(draft)} onPress={() => onOpen('days')} />
        <Row glyph="time" title="Mes horaires" value={timeSummary(draft)} onPress={() => onOpen('time')} />
        {draft.type === 'execution' ? <Row glyph="loop" title="Mes séances" value={draft.times?.length ? draft.times.join(' · ') : `${draft.sessions} par jour`} onPress={() => onOpen('sessions')} /> : null}
        {onRhythm ? <Row glyph="loop" title="Rattrapage" value={draft.rhythmCarry === undefined ? 'Rythme du suivi' : draft.rhythmCarry ? 'Oui · cumul' : 'Non · jour par jour'} onPress={onRhythm} /> : null}
        {onAdapt ? <Row glyph="adapt" title="Adapter mon programme" value={draft.adapt.length ? `${draft.adapt.length} adaptation${draft.adapt.length > 1 ? 's' : ''}` : 'Pauses, exceptions'} onPress={onAdapt} /> : null}
      </Box>
      {missing.length ? <Text style={styles.warn}>Il manque : {missing.join(', ')}</Text> : null}
      <Cta label="Créer et commencer" onPress={onStart} disabled={missing.length > 0} busy={busy} />
      {onMore ? <Cta2 label="Aller plus loin" onPress={onMore} /> : null}
    </>
  );
}

/** Mon objectif : s'adapte au type de suivi, valeurs liées calculées dans les deux sens. */
export function ObjectiveView({ draft, onChange, onClose, onBack }: Common) {
  const [typeOpen, setTypeOpen] = useState(false);
  const d = draft;
  const occ = occurrencesIn(d);
  const set = (patch: Partial<EngagementDraft>) => onChange({ ...d, ...patch, origins: { ...d.origins, value: 'edited' } });
  const typeLabel = ENGAGEMENT_TYPES.find((t) => t.id === d.type)?.label ?? d.type;

  const body = () => {
    if (d.type === 'execution') return <Hint>Aucune quantité à régler : chaque jour, vous indiquez fait ou pas fait.</Hint>;
    if (d.type === 'valeur_simple' || d.type === 'counter') {
      return (
        <>
          <Seg value={d.objectiveMode} onChange={(m) => set({ objectiveMode: m })} options={[{ id: 'achieve', label: 'Atteindre' }, { id: 'avoid', label: 'Ne pas dépasser' }]} />
          <View style={styles.two}>
            <View style={{ flex: 1 }}><TextBox label="Unité" value={d.unit ?? ''} onChangeText={(t) => set({ unit: t })} placeholder="km, pages, verres…" /></View>
            {d.type === 'counter' ? <View style={{ flex: 1 }}><TextBox label="Valeur de départ" value={fmtNum(d.startValue)} onChangeText={(t) => set({ startValue: parseNum(t) ?? 0 })} keyboardType="decimal-pad" unit={d.unit} /></View> : null}
          </View>
          <LinkedPair
            a={{ label: `Par ${perLabel(d)}`, display: fmtNum(d.value), unit: d.unit, onEdit: (t) => set({ value: parseNum(t) }) }}
            b={{ label: 'Objectif total', display: fmtNum(totalOf(d)), unit: d.unit, onEdit: (t) => { const n = parseNum(t); set({ value: n === undefined ? undefined : round2(n / occ) }); } }}
          />
          <Hint>{occ} {occ > 1 ? 'occurrences' : 'occurrence'} sur la période. Modifiez l’une des deux valeurs : l’autre suit.</Hint>
        </>
      );
    }
    if (d.type === 'chronometer') {
      return (
        <>
          <LinkedPair
            a={{ label: `Durée visée par ${perLabel(d)}`, display: fmtNum(d.value), unit: 'min', onEdit: (t) => set({ value: parseNum(t) }) }}
            b={{ label: 'Total sur la période', display: fmtNum(round2(((d.value ?? 0) * occ) / 60)), unit: 'h', onEdit: (t) => { const n = parseNum(t); set({ value: n === undefined ? undefined : round2((n * 60) / occ) }); } }}
          />
          <Hint>Le chrono compte jusqu’à la durée visée. Saisissez le total : Ling en déduit la durée de chaque {perLabel(d)}.</Hint>
        </>
      );
    }
    if (d.type === 'chronocompta') {
      return (
        <>
          <LinkedPair
            a={{ label: 'Objectif', display: fmtNum(d.value), unit: 'h', onEdit: (t) => set({ value: parseNum(t) }) }}
            b={{ label: 'Paliers à atteindre', display: String(paliersOf(d)), onEdit: (t) => { const n = parseNum(t); set({ value: n === undefined ? undefined : round2(d.startHours + (n * (d.stepMinutes || 12)) / 60) }); } }}
          />
          <View style={styles.two}>
            <View style={{ flex: 1 }}><TextBox label="Minutes par palier" value={fmtNum(d.stepMinutes || 12)} onChangeText={(t) => set({ stepMinutes: parseNum(t) })} keyboardType="decimal-pad" unit="min" /></View>
            <View style={{ flex: 1 }}><TextBox label="Décalage de départ" value={fmtNum(d.startHours)} onChangeText={(t) => set({ startHours: parseNum(t) ?? 0 })} keyboardType="decimal-pad" unit="h" /></View>
          </View>
          <Field label="Calcul de la cible"><Seg value={d.chronoAuto ? 'auto' : 'manual'} onChange={(m) => set({ chronoAuto: m === 'auto' })} options={[{ id: 'auto', label: 'Automatique' }, { id: 'manual', label: 'Manuel' }]} /></Field>
          <Hint>Chaque {fmtNum(d.stepMinutes || 12)} min = 1. Modifiez les paliers : l’objectif en heures suit.</Hint>
        </>
      );
    }
    if (d.type === 'simple') {
      const variation = d.value !== undefined ? round2(d.value - d.startValue) : undefined;
      return (
        <>
          <Seg value={d.objectiveMode} onChange={(m) => set({ objectiveMode: m })} options={[{ id: 'achieve', label: 'Atteindre' }, { id: 'avoid', label: 'Ne pas dépasser' }]} />
          <View style={styles.two}>
            <View style={{ flex: 1 }}><TextBox label="Valeur de départ" value={fmtNum(d.startValue)} onChangeText={(t) => set({ startValue: parseNum(t) ?? 0 })} keyboardType="decimal-pad" unit={d.unit} /></View>
            <View style={{ flex: 1 }}><TextBox label="Unité" value={d.unit ?? ''} onChangeText={(t) => set({ unit: t })} placeholder="kg, h…" /></View>
          </View>
          <LinkedPair
            a={{ label: 'Objectif', display: fmtNum(d.value), unit: d.unit, onEdit: (t) => set({ value: parseNum(t) }) }}
            b={{ label: 'Variation', display: variation === undefined ? '' : `${variation > 0 ? '+' : variation < 0 ? '−' : ''}${fmtNum(Math.abs(variation))}`, unit: d.unit, onEdit: (t) => { const n = parseNum(t.replace('−', '-')); set({ value: n === undefined ? undefined : round2(d.startValue + n) }); } }}
          />
          <Hint>Saisissez « −4 » : Ling calcule l’objectif à partir de la valeur de départ.</Hint>
        </>
      );
    }
    if (d.type === 'list_calculated') {
      return (
        <>
          <View style={styles.two}>
            <View style={{ flex: 1.4 }}><TextBox label="Budget" value={fmtNum(d.value)} onChangeText={(t) => set({ value: parseNum(t) })} keyboardType="decimal-pad" unit={d.unit || 'FCFA'} /></View>
            <View style={{ flex: 1 }}><TextBox label="Unité" value={d.unit ?? 'FCFA'} onChangeText={(t) => set({ unit: t })} /></View>
          </View>
          <Hint>Les éléments de la liste se saisissent dans la Ling ; la somme et le reste du budget se calculent seuls.</Hint>
        </>
      );
    }
    if (d.type === 'rechute') {
      return (
        <>
          <Hint>Une rechute n’a pas de cible : Ling mesure le temps sans rechute.</Hint>
          <Field label="Date de départ">
            <Chips value={d.startDate === todayKey() ? 'now' : d.startDate === addDays(todayKey(), -1) ? 'yest' : undefined}
              onChange={(id) => onChange({ ...d, startDate: id === 'now' ? todayKey() : addDays(todayKey(), -1), origins: { ...d.origins, value: 'edited' } })}
              options={[{ id: 'now', label: 'Aujourd’hui' }, { id: 'yest', label: 'Hier' }]} />
          </Field>
          <TextBox label="Heure de départ" value={d.time ?? ''} onChangeText={(t) => onChange({ ...d, time: t })} placeholder="HH:MM (facultatif)" />
        </>
      );
    }
    return null;
  };

  return (
    <>
      <SheetHeader title="Mon objectif" onBack={onBack} onClose={onClose} />
      <Press accessibilityRole="button" onPress={() => setTypeOpen((v) => !v)} style={styles.typeRow}>
        <Text style={styles.typeLabel}>Type de suivi</Text>
        <Text style={styles.typeValue}>{typeLabel}</Text>
        <LingGlyph name={typeOpen ? 'down' : 'chev'} size={13} color={p.textMuted} />
      </Press>
      {typeOpen ? (
        <Chips value={d.type} onChange={(t) => { onChange(withType(d, t)); setTypeOpen(false); }} options={ENGAGEMENT_TYPES} />
      ) : null}
      {body()}
      <Cta label="Valider" onPress={onBack} />
    </>
  );
}

const ORDINALS = [{ id: '1', label: '1er' }, { id: '2', label: '2e' }, { id: '3', label: '3e' }, { id: '4', label: '4e' }, { id: '-1', label: 'Dernier' }] as const;
const RULE_KINDS = [{ id: 'nth', label: 'Jour du mois' }, { id: 'last', label: 'Derniers jours' }, { id: 'dom', label: 'Le … du mois' }, { id: 'every', label: 'Un jour sur …' }] as const;

/** Fréquence avancée : « premier dimanche du mois », « 3 derniers jours du mois », « le 15 de chaque mois », « un jour sur deux ». */
function AdvancedRule({ d, edit }: { d: EngagementDraft; edit: (patch: Partial<EngagementDraft>) => void }) {
  const [text, setText] = useState('');
  const on = d.rhythm === 'rule' && !!d.rule;
  const [kind, a = '1', b = 'dim'] = (d.rule ?? 'nth:1:dim').split(':');
  const n = Number(a) || 1;
  const setRule = (rule: string) => edit({ rhythm: 'rule', rule });
  const bump = (delta: number, min: number, max: number) => setRule(`${kind}:${Math.min(max, Math.max(min, n + delta))}`);
  const change = (id: string) => setRule(id === 'nth' ? 'nth:1:dim' : id === 'last' ? 'last:3' : id === 'dom' ? 'dom:15' : 'every:2');
  const understand = (t: string) => { setText(t); const r = parseRuleText(t); if (r) setRule(r); };
  if (!on) {
    return (
      <Press accessibilityRole="button" accessibilityLabel="Fréquence avancée" onPress={() => setRule('nth:1:dim')} style={styles.advLink}>
        <LingGlyph name="rule" size={16} color={p.textSecondary} />
        <Text style={styles.advLinkTxt}>Fréquence avancée</Text>
        <Text style={styles.advHint}>premier dimanche du mois…</Text>
      </Press>
    );
  }
  const unitMax = kind === 'dom' ? 31 : kind === 'every' ? 30 : 15;
  return (
    <Box>
      <Text style={styles.advTitle}>Fréquence avancée</Text>
      <TextBox label="Dites-le avec vos mots" value={text} onChangeText={understand} placeholder="ex. le premier dimanche du mois" />
      <Chips value={kind as 'nth'} onChange={change} options={RULE_KINDS as never} />
      {kind === 'nth' ? (
        <>
          <Chips value={a} onChange={(id) => setRule(`nth:${id}:${b}`)} options={ORDINALS as never} />
          <View style={styles.days}>
            {WEEKDAYS.map((w) => (
              <Pressable accessibilityRole="button" accessibilityLabel={w.label} accessibilityState={{ selected: b === w.id }} key={w.id} onPress={() => setRule(`nth:${a}:${w.id}`)} style={[styles.day, b === w.id && styles.dayOn]}>
                <Text style={[styles.dayText, b === w.id && styles.dayTextOn]}>{w.short}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <View style={styles.prioRow}>
          <Text style={styles.prioLabel}>{kind === 'last' ? 'Nombre de jours' : kind === 'dom' ? 'Jour du mois' : 'Tous les … jours'}</Text>
          <Press accessibilityRole="button" accessibilityLabel="Moins" onPress={() => bump(-1, kind === 'every' ? 2 : 1, unitMax)} style={styles.miniBtn}><Text style={styles.stepTxt}>−</Text></Press>
          <Text style={styles.prioVal}>{n}</Text>
          <Press accessibilityRole="button" accessibilityLabel="Plus" onPress={() => bump(1, kind === 'every' ? 2 : 1, unitMax)} style={styles.miniBtn}><Text style={styles.stepTxt}>+</Text></Press>
        </View>
      )}
      <Press accessibilityRole="button" accessibilityLabel="Retirer la fréquence avancée" onPress={() => edit({ rhythm: 'daily', rule: undefined })} style={styles.advLink}>
        <Text style={styles.advHint}>Revenir aux rythmes simples</Text>
      </Press>
    </Box>
  );
}

/** Rattrapage : l'avance et le retard se cumulent-ils dans le rythme ? Les journées ✓ / ✗ restent strictes. */
export const RHYTHM_CHOICES = [
  { carry: false, title: 'Non · chaque jour est indépendant', sub: 'Le rythme se calcule jour par jour. Faire plus aujourd’hui ne compte pas pour demain. Ex. : boire 2 L par jour.' },
  { carry: true, title: 'Oui · l’avance et le retard se cumulent', sub: 'Une avance compense un retard dans le rythme. La journée manquée reste « non faite ». Ex. : marcher 1 km par jour.' },
] as const;

export function RhythmView({ draft, onChange, onClose, onBack }: Common) {
  return (
    <>
      <SheetHeader title="Rattrapage" onBack={onBack} onClose={onClose} />
      <Text style={styles.sub}>L’avance d’un jour peut-elle compenser le retard d’un autre ?</Text>
      {RHYTHM_CHOICES.map((o) => {
        const on = draft.rhythmCarry === o.carry;
        return (
          <Press key={String(o.carry)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.title} onPress={() => onChange({ ...draft, rhythmCarry: o.carry })} style={[styles.rhOpt, on && styles.rhOptOn]}>
            <View style={[styles.rhRadio, on && styles.rhRadioOn]}>{on ? <View style={styles.rhDot} /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rhTitle}>{o.title}</Text>
              <Text style={styles.rhSub}>{o.sub}</Text>
            </View>
          </Press>
        );
      })}
      <Hint>Dans les deux cas, une journée manquée reste ✗ même si vous compensez plus tard. Seul le rythme change.</Hint>
      <Cta label="Valider" onPress={onBack} />
    </>
  );
}

/** Adapter mon programme : une pause (rien d'attendu) ou une exception (autre valeur) sur une période. */
export function AdaptView({ draft, onChange, onClose, onBack }: Common) {
  const d = draft;
  const end = endDateOf(d.startDate, d.durationDays);
  const numeric = d.type === 'valeur_simple' || d.type === 'counter';
  const [kind, setKind] = useState<'exclusion' | 'exception'>('exclusion');
  const [from, setFrom] = useState(addDays(d.startDate, 1));
  const [to, setTo] = useState(addDays(d.startDate, 1));
  const [value, setValue] = useState('');
  const num = parseNum(value);
  const error = !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) ? 'Dates au format AAAA-MM-JJ.'
    : to < from ? 'La fin est avant le début.'
    : from < d.startDate || from > end ? `Choisissez une date entre le ${formatHumanDate(d.startDate)} et le ${formatHumanDate(end)}.`
    : kind === 'exception' && !(num !== undefined && num >= 0) ? 'Indiquez la valeur attendue.' : '';
  const add = () => {
    if (error) return;
    const rule: ScheduleRule = { id: `r_${Date.now().toString(36)}`, kind, startDate: from, endDate: to < end ? to : end, value: kind === 'exception' ? num : undefined, createdAt: new Date().toISOString() };
    onChange({ ...d, adapt: [rule, ...d.adapt] });
  };
  return (
    <>
      <SheetHeader title="Adapter mon programme" onBack={onBack} onClose={onClose} />
      <Text style={styles.sub}>Un déplacement, une pause, une semaine allégée : Ling en tient compte, sans retard.</Text>
      <Seg value={kind} onChange={setKind} options={numeric ? [{ id: 'exclusion', label: 'Pause' }, { id: 'exception', label: 'Autre valeur' }] : [{ id: 'exclusion', label: 'Pause' }]} />
      <View style={styles.two}>
        <View style={{ flex: 1 }}><TextBox label="Du" value={from} onChangeText={setFrom} placeholder="AAAA-MM-JJ" /></View>
        <View style={{ flex: 1 }}><TextBox label="Au" value={to} onChangeText={setTo} placeholder="AAAA-MM-JJ" /></View>
      </View>
      {kind === 'exception' ? <TextBox label="Valeur attendue par jour" value={value} onChangeText={setValue} keyboardType="decimal-pad" unit={d.unit} /> : null}
      {error ? <Text style={styles.warn}>{error}</Text> : null}
      <Cta2 label="Ajouter" onPress={add} />
      {d.adapt.length ? (
        <Box>
          {d.adapt.map((r, i) => (
            <View key={r.id} style={[styles.adaptRow, i > 0 && styles.adaptLine]}>
              <LingGlyph name={r.kind === 'exclusion' ? 'down' : 'adapt'} size={18} color={p.text} />
              <Text style={styles.adaptTxt}>{describeRule(r, d.unit ?? '', formatHumanDate)}</Text>
              <Press accessibilityRole="button" accessibilityLabel="Retirer cette adaptation" onPress={() => onChange({ ...d, adapt: d.adapt.filter((x) => x.id !== r.id) })} hitSlop={8}>
                <LingGlyph name="x" size={16} color={p.textSecondary} />
              </Press>
            </View>
          ))}
        </Box>
      ) : null}
      <Cta label="Valider" onPress={onBack} />
    </>
  );
}

/** Mes jours : rythme, jours choisis, nombre d'occurrences ⇄ fin de période. */
export function DaysView({ draft, onChange, onClose, onBack }: Common) {
  const d = draft;
  const end = endDateOf(d.startDate, d.durationDays);
  const edit = (patch: Partial<EngagementDraft>) => onChange({ ...d, ...patch, origins: { ...d.origins, frequency: 'edited' } });
  const toggle = (id: Weekday) => {
    const set = d.weekdays.includes(id) ? d.weekdays.filter((x) => x !== id) : [...d.weekdays, id];
    edit({ rhythm: set.length ? 'weekdays' : 'daily', weekdays: WEEKDAYS.map((w) => w.id).filter((x) => set.includes(x)) });
  };
  return (
    <>
      <SheetHeader title="Mes jours" onBack={onBack} onClose={onClose} />
      <Seg
        value={d.rhythm === 'weekdays' ? 'weekdays' : d.rhythm}
        onChange={(r: Rhythm) => edit({ rhythm: r, weekdays: r === 'weekdays' && !d.weekdays.length ? ['lun', 'mar', 'mer', 'jeu', 'ven'] : d.weekdays })}
        options={[{ id: 'daily', label: 'Tous les jours' }, { id: 'weekdays', label: 'Jours choisis' }, { id: 'weekly', label: 'Semaine' }, { id: 'monthly', label: 'Mois' }]}
      />
      {d.rhythm === 'weekdays' ? (
        <View style={styles.days}>
          {WEEKDAYS.map((w) => (
            <Pressable accessibilityRole="button" accessibilityLabel={w.label} accessibilityState={{ selected: d.weekdays.includes(w.id) }} key={w.id} onPress={() => toggle(w.id)} style={[styles.day, d.weekdays.includes(w.id) && styles.dayOn]}>
              <Text style={[styles.dayText, d.weekdays.includes(w.id) && styles.dayTextOn]}>{w.short}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <AdvancedRule d={d} edit={edit} />
      <LinkedPair
        a={{ label: 'Occurrences', display: String(occurrencesIn(d)), keyboardType: 'number-pad', onEdit: (t) => { const n = parseNum(t); if (n && n > 0) onChange({ ...d, durationDays: durationForOccurrences(d, n), origins: { ...d.origins, duration: 'edited' } }); } }}
        b={{ label: 'Fin de période', display: end, keyboardType: 'default', placeholder: 'AAAA-MM-JJ', onEdit: (t) => { if (/^\d{4}-\d{2}-\d{2}$/.test(t) && t >= d.startDate) onChange({ ...d, durationDays: Math.min(3650, durationBetween(d.startDate, t)), origins: { ...d.origins, duration: 'edited' } }); } }}
      />
      <Hint>{rhythmLabel(d)} · {occurrencesIn(d)} fois jusqu’au {formatHumanDate(end)}. Changez le nombre d’occurrences : la fin se recalcule.</Hint>
      <Cta label="Valider" onPress={onBack} />
    </>
  );
}

/** Mes horaires : un moment de la journée ou une heure précise. */
export function TimeView({ draft, onChange, onClose, onBack }: Common) {
  const d = draft;
  const preset = d.time === '07:00' ? 'morning' : d.time === '12:00' ? 'noon' : d.time === '19:00' ? 'evening' : d.time ? 'custom' : 'none';
  const pick = (id: string) => onChange({ ...d, time: id === 'morning' ? '07:00' : id === 'noon' ? '12:00' : id === 'evening' ? '19:00' : id === 'none' ? undefined : d.time ?? '08:00' });
  return (
    <>
      <SheetHeader title="Mes horaires" onBack={onBack} onClose={onClose} />
      <Chips value={preset} onChange={pick} options={[{ id: 'none', label: 'Aucun' }, { id: 'morning', label: 'Matin' }, { id: 'noon', label: 'Midi' }, { id: 'evening', label: 'Soir' }, { id: 'custom', label: 'Heure précise' }]} />
      {preset === 'custom' ? <TextBox label="Heure" value={d.time ?? ''} onChangeText={(t) => onChange({ ...d, time: t })} placeholder="HH:MM" /> : null}
      <Hint>{d.time ? `Ling vous rappelle votre engagement vers ${d.time}.` : 'Sans horaire, l’engagement vaut pour toute la journée.'}</Hint>
      <Cta label="Valider" onPress={onBack} />
    </>
  );
}

/** Modale 3 · Aller plus loin : niveau de suivi, reporting, supervision, rappels, priorités (plan d'engagement). */
export function MoreView({ draft, onChange, onClose, onBack, onStart, busy, missing }: Common & { onStart: () => void; busy: boolean; missing: string[] }) {
  const m = draft.more;
  const [prio, setPrio] = useState(false);
  const set = (patch: Partial<MoreSettings>) => onChange({ ...draft, more: { ...m, ...patch } });
  const cadence = m.reportingCadence === 'per_occurrence' ? 'Par séance' : m.reportingCadence === 'monthly' ? 'Mensuel' : 'Hebdomadaire';
  const stepper = (label: string, value: number, key: 'importance' | 'urgency') => (
    <View style={styles.prioRow}>
      <Text style={styles.prioLabel}>{label}</Text>
      <Press accessibilityRole="button" accessibilityLabel={`Moins ${label}`} onPress={() => set({ [key]: Math.max(1, value - 1) } as Partial<MoreSettings>)} style={styles.miniBtn}><Text style={styles.stepTxt}>−</Text></Press>
      <Text style={styles.prioVal}>{value}/5</Text>
      <Press accessibilityRole="button" accessibilityLabel={`Plus ${label}`} onPress={() => set({ [key]: Math.min(5, value + 1) } as Partial<MoreSettings>)} style={styles.miniBtn}><Text style={styles.stepTxt}>+</Text></Press>
    </View>
  );
  return (
    <>
      <SheetHeader title="Aller plus loin" onBack={onBack} onClose={onClose} step={3} />
      <Hint>Rien n’est obligatoire. Vous pourrez modifier ces options plus tard.</Hint>
      <Field label="Mon niveau de suivi">
        <Seg value={m.level} onChange={(level) => set({ level })} options={[{ id: 'libre', label: 'Libre' }, { id: 'vigilant', label: 'Vigilant' }, { id: 'rigoureux', label: 'Rigoureux' }]} />
      </Field>
      <Box>
        <SwitchRow first glyph="report" title="Rendre compte" sub={m.reportingEnabled ? `${cadence} · ${m.reportingRequired ? 'obligatoire' : 'facultatif'}` : 'Reporting désactivé'} on={m.reportingEnabled} onChange={(v) => set({ reportingEnabled: v })} />
        {m.reportingEnabled ? (
          <View style={styles.inline}>
            <Chips value={m.reportingCadence} onChange={(c) => set({ reportingCadence: c })} options={[{ id: 'per_occurrence', label: 'Par séance' }, { id: 'weekly', label: 'Hebdomadaire' }, { id: 'monthly', label: 'Mensuel' }]} />
            <SwitchRow first glyph="check" title="Obligatoire" on={m.reportingRequired} onChange={(v) => set({ reportingRequired: v })} />
          </View>
        ) : null}
        <SwitchRow glyph="eye" title="Être supervisé" sub={m.supervisionEnabled ? 'Supervision activée' : undefined} on={m.supervisionEnabled} onChange={(v) => set({ supervisionEnabled: v })} />
        <SwitchRow glyph="bell" title="Mes rappels" sub={m.remindersEnabled ? 'Rappels activés' : undefined} on={m.remindersEnabled} onChange={(v) => set({ remindersEnabled: v })} />
        <Row glyph="flag" title="Mes priorités" value={`Importance ${m.importance}/5 · Urgence ${m.urgency}/5`} onPress={() => setPrio((v) => !v)} />
        {prio ? <View style={styles.inline}>{stepper('Importance', m.importance, 'importance')}{stepper('Urgence', m.urgency, 'urgency')}</View> : null}
      </Box>
      <Cta label="Créer et commencer" onPress={onStart} disabled={missing.length > 0} busy={busy} />
    </>
  );
}

/** Mes séances : plusieurs fois par jour (types « fait / pas fait »). */
export function SessionsView({ draft, onChange, onClose, onBack }: Common) {
  const d = draft;
  const set = (n: number) => onChange({ ...d, times: undefined, sessions: Math.max(1, Math.min(8, n)) });
  return (
    <>
      <SheetHeader title="Mes séances" onBack={onBack} onClose={onClose} />
      <TimeBubbles value={d.times ?? []} onChange={(times) => onChange({ ...d, times: times.length ? times : undefined, sessions: Math.max(1, times.length) })} />
      {d.times?.length ? <ToleranceChips value={d.toleranceMin ?? DEFAULT_TIME_TOLERANCE} onChange={(toleranceMin) => onChange({ ...d, toleranceMin })} /> : (
        <>
          <Hint>Sans heure précise, choisis seulement combien de fois par jour.</Hint>
          <View style={styles.stepper}>
            <Press accessibilityRole="button" accessibilityLabel="Moins" onPress={() => set(d.sessions - 1)} style={styles.stepBtn}><Text style={styles.stepTxt}>−</Text></Press>
            <Text style={styles.stepVal}>{d.sessions}</Text>
            <Press accessibilityRole="button" accessibilityLabel="Plus" onPress={() => set(d.sessions + 1)} style={styles.stepBtn}><Text style={styles.stepTxt}>+</Text></Press>
          </View>
          <Text style={styles.center}>séance{d.sessions > 1 ? 's' : ''} par jour</Text>
          <Hint>{d.sessions > 1 ? 'Les séances sont réparties dans la journée.' : 'Une seule fois par jour.'}</Hint>
        </>
      )}
      <Cta label="Valider" onPress={onBack} />
    </>
  );
}

const styles = StyleSheet.create({
  rhOpt: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1.5, borderColor: p.border, borderRadius: 14, padding: 12, backgroundColor: p.surface },
  rhOptOn: { borderColor: p.primary, backgroundColor: p.surfaceSecondary },
  rhRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: p.textSecondary, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  rhRadioOn: { borderColor: p.primary },
  rhDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: p.primary },
  rhTitle: { color: p.text, fontSize: 14, fontWeight: '800' },
  rhSub: { color: p.textSecondary, fontSize: 12, lineHeight: 17, marginTop: 2 },
  adaptRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  adaptLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
  adaptTxt: { flex: 1, color: p.text, fontSize: 13, fontWeight: '700' },
  advLink: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  advLinkTxt: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  advHint: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  advTitle: { color: p.text, fontSize: 14, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12 },
  warn: { color: p.primary, fontSize: 12, fontWeight: '800' },
  two: { flexDirection: 'row', gap: 8 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  typeLabel: { flex: 1, color: p.text, fontSize: 12.5, fontWeight: '800' },
  typeValue: { color: p.textSecondary, fontSize: 12.5, fontWeight: '700' },
  days: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: p.border, borderRadius: 9, paddingVertical: 8, backgroundColor: p.surface },
  dayOn: { backgroundColor: p.primary, borderColor: p.primary },
  dayText: { color: p.text, fontSize: 12, fontWeight: '800' },
  dayTextOn: { color: p.background },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { color: p.text, fontSize: 20, fontWeight: '800' },
  stepVal: { color: p.text, fontSize: 28, fontWeight: '800', minWidth: 30, textAlign: 'center' },
  inline: { gap: 8, paddingBottom: 10 },
  prioRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prioLabel: { flex: 1, color: p.text, fontSize: 12.5, fontWeight: '700' },
  prioVal: { minWidth: 36, textAlign: 'center', color: p.text, fontSize: 13, fontWeight: '800' },
  miniBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center', color: p.textMuted, fontSize: 13 },
});

