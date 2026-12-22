import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { DateSheet } from '@/components/DateSheet';
import { FocusDetails } from '@/components/FocusLayout';
import { HoursSheet } from '@/components/HoursSheet';
import { LingClosureSheet } from '@/components/LingClosureSheet';
import { ObjectiveSheet } from '@/components/ObjectiveSheet';
import { ThresholdSheet } from '@/components/ThresholdSheet';
import { PeriodSheet, useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { WhereIAmCard } from '@/components/day/WhereIAmCard';
import { DateInput } from '@/components/kit/DateTimeInput';
import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { ExecutionFocusDashboard } from '@/components/reports/ExecutionFocusDashboard';
import { OccurrenceCalendar } from '@/components/standard/OccurrenceCalendar';
import { updateTaskEngagement } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { useComfort } from '@/utils/comfort';
import { plannedExecutionTimesOnDate } from '@/utils/dailyProgress';
import { formatHumanDate, todayKey } from '@/utils/date';
import { dayOfEngagement, isOnce, onceState, plannedDaysText } from '@/utils/engagementFacts';
import { executionRoute } from '@/utils/executionNavigation';
import { FOLLOW_LEVELS, followLevelOf, timeToleranceOf } from '@/utils/followLevel';
import { settingsRoute } from '@/utils/lingActions';
import { hasTypeBoard, isLiveOnly, relapseDays, typeBoard, withoutCalendar } from '@/utils/typeFacts';
import { suspensionsFor } from '@/utils/suspensions';
import { entryTimesOf, entryTypeOf } from '@/utils/programmedEntry';
import { isDown, isQuantity, isReading, quantityFacts, quantityText, quantityUnit, readingFacts, withUnit } from '@/utils/quantityFacts';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';
import { whereFacts, type Fact, type WhereTone } from '@/utils/whereIAm';

type Sheet = null | 'engagement' | 'hours' | 'threshold' | 'objective' | 'periods' | 'details' | 'declare' | 'pause' | 'close';
type IconName = keyof typeof Ionicons.glyphMap;
type Widget = { key: string; value: string; label: string; tone: WhereTone; onPress?: () => void };
const TONES: Record<WhereTone, { fg: string; bg: string }> = {
  ok: { fg: p.success, bg: p.successContainer }, warn: { fg: p.warning, bg: p.warningContainer },
  bad: { fg: p.danger, bg: p.dangerContainer }, plain: { fg: p.text, bg: p.surfaceSecondary },
};

/** Tableau de bord standard : l'engagement, où j'en suis, les faits, le calendrier, puis les autres fenêtres. */
export function StandardDashboardPage({ task, rows, details, onDetails, onInvite, onColor, onCombine }: {
  task: Task; rows: Execution[]; onInvite: () => void; onColor: () => void; onCombine: () => void;
  /** Ancien tableau complet du type, gardé dans « Tableau détaillé ». */
  details?: (close: () => void) => ReactNode;
  /** Quand l'ancien tableau est un écran à part. */
  onDetails?: () => void;
}) {
  const router = useRouter();
  const today = todayKey();
  const settings = useDaySettings();
  const { showNumbers } = useComfort();
  const { days } = useLingDays(task, rows, settings);
  const level = followLevelOf(task, settings.defaultFollowLevel);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [date, setDate] = useState<string | null>(null);
  const [declareOn, setDeclareOn] = useState(today);
  const [facts, setFacts] = useState<{ title: string; list: Fact[]; intro?: string } | null>(null);
  const model = useMemo(() => whereFacts(days, level), [days, level]);
  const once = isOnce(task);
  const oneTime = useMemo(() => (once ? onceState(task, rows, today) : null), [once, task, rows, today]);
  const marked = useMemo(() => (oneTime ? new Set(oneTime.done) : isReading(task) ? new Set(rows.filter((row) => row.status === 'done').map((row) => row.date)) : null), [oneTime, task, rows]);
  /* Une seule fois, ou valeur relevée : seuls les jours où c'est fait se marquent, aucun jour n'est « raté ». */
  const relapse = task.trackingType === 'rechute';
  const calendarDays = useMemo(() => (relapse ? relapseDays(rows, days) : marked ? days.map((day) => (marked.has(day.date) ? { ...day, progress: 100, mark: 'y' as const, closed: true, excluded: false } : { ...day, progress: null, mark: '' as const })) : days), [relapse, rows, marked, days]);
  /* Chrono, pointage, listes, rechute, début et fin : les faits propres au type. */
  const board = useMemo(() => (hasTypeBoard(task) ? typeBoard(task, rows, days, level, today) : null), [task, rows, days, level, today]);
  const live = isLiveOnly(task);
  const counting = isQuantity(task);
  const down = isDown(task);
  const reading = isReading(task);
  const read = useMemo(() => (reading ? readingFacts(task, rows) : null), [reading, task, rows]);
  const unit = quantityUnit(task);
  const amount = useMemo(() => (counting ? quantityFacts(task, rows, days, level, today) : null), [counting, task, rows, days, level, today]);
  const times = plannedExecutionTimesOnDate(task, today);
  const close = () => setSheet(null);
  const judged = level !== 'libre';
  const paused = task.engagementState === 'suspended';
  const tolerance = timeToleranceOf(task);
  const windows = task.scheduleWindows ?? [];
  const open = (on: string, time?: string) => router.push(((route) => ({ ...route, params: { ...route.params, ...(time ? { plannedTime: time } : {}) } }))(executionRoute(task, { openExecution: true, smartDate: on })) as never);

  const hoursText = times.length ? times.join(' · ') : windows.length ? windows.map((w) => `${w.startTime} à ${w.endTime}`).join(' · ') : 'À toute heure';
  const rule = times.length ? (tolerance ? `${tolerance} min de retard permis` : 'Sans retard') : null;
  const togglePause = async () => {
    close();
    const next = paused ? 'active' : 'suspended';
    try { await updateTaskEngagement(task.id, { engagementState: next, suspensions: suspensionsFor(task, next, today) ?? [] }); } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); }
  };

  const seriesIntro = (run: { count: number; from: string; to: string }) => run.count === 1 ? `Un jour sans écart : ${formatHumanDate(run.from)}.` : `${run.count} jours de suite sans écart, du ${formatHumanDate(run.from)} au ${formatHumanDate(run.to)}.`;
  const todayFacts: Fact[] = counting ? rows.filter((row) => row.date === today && row.status !== 'pending').sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .map((row) => ({ date: row.date, time: row.createdAt ? new Date(row.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '', text: `${getExecutionEffectiveValue(row) > 0 ? '+' : ''}${withUnit(getExecutionEffectiveValue(row), unit)}`, tone: 'ok' as const })) : [];
  const late = amount?.balance != null && amount.balance < 0;
  /* Compteur : des quantités, pas des heures. Chaque valeur ouvre les jours qui l'expliquent. */
  const amountWidgets: Widget[] = !amount || level === 'sans_suivi' ? [] : [
    { key: 'today', value: amount.today.target && !down ? `${quantityText(amount.today.done)}/${quantityText(amount.today.target)}` : quantityText(Math.abs(amount.today.done)), label: down ? 'Retirés aujourd’hui' : 'Aujourd’hui', tone: amount.today.target && amount.today.left === 0 ? 'ok' : 'plain', onPress: todayFacts.length ? () => setFacts({ title: 'Aujourd’hui', list: todayFacts }) : undefined },
    { key: 'total', value: quantityText(amount.total), label: down ? 'Reste en tout' : amount.goal ? `En tout, sur ${quantityText(amount.goal)}` : 'En tout', tone: amount.goal && amount.total >= amount.goal && !down ? 'ok' : 'plain', onPress: () => setSheet('objective') },
    ...(down ? [] : [
      ...(amount.balance != null ? [{ key: 'balance', value: quantityText(Math.abs(amount.balance)), label: late ? 'À rattraper' : amount.balance > 0 ? 'D’avance' : 'Juste à jour', tone: (late ? (judged ? 'warn' : 'plain') : 'ok') as WhereTone,
        onPress: late || amount.balance > 0 ? () => setFacts({ title: late ? 'À rattraper' : 'D’avance', list: late ? amount.short : [], intro: late ? `Jusqu’à hier, il manque ${withUnit(-amount.balance!, unit)}. Les jours où il a manqué quelque chose :` : `Jusqu’à hier, tu as fait ${withUnit(amount.balance!, unit)} de plus que prévu.` }) : undefined }] : []),
      { key: 'short', value: String(amount.short.length), label: amount.short.length === 1 ? 'Jour incomplet' : 'Jours incomplets', tone: (amount.short.length ? (judged ? 'warn' : 'plain') : 'ok') as WhereTone, onPress: amount.short.length ? () => setFacts({ title: 'Jours incomplets', list: amount.short }) : undefined },
      ...(amount.best ? [{ key: 'record', value: quantityText(amount.best.value), label: 'Ton meilleur jour', tone: 'ok' as WhereTone, onPress: () => setDate(amount.best!.date) }] : []),
      { key: 'best', value: amount.series ? `${amount.series.count} j` : '0 j', label: 'Ta meilleure série', tone: (amount.series ? 'ok' : 'plain') as WhereTone, onPress: amount.series ? () => setFacts({ title: 'Ta meilleure série', list: [], intro: seriesIntro(amount.series!) }) : undefined },
    ]),
  ];
  /* Valeur relevée : le dernier relevé, ce qui a bougé, ce qui reste jusqu'à l'objectif. */
  const readFacts = (): Fact[] => (read?.list ?? []).map((entry) => ({ date: entry.date, time: '', text: `${withUnit(entry.value, unit)}${entry.change ? `, ${entry.change > 0 ? '+' : ''}${quantityText(entry.change)}` : ''}`, tone: 'plain' }));
  const readWidgets: Widget[] = !read ? [] : [
    { key: 'latest', value: quantityText(read.latest), label: 'Dernier relevé', tone: read.reached ? 'ok' : 'plain', onPress: () => setDate(read.date) },
    ...(read.change != null ? [{ key: 'change', value: `${read.change > 0 ? '+' : ''}${quantityText(read.change)}`, label: 'Depuis le relevé d’avant', tone: 'plain' as WhereTone, onPress: () => setFacts({ title: 'Mes relevés', list: readFacts() }) }] : []),
    ...(read.gap != null ? [{ key: 'gap', value: read.reached ? '✓' : quantityText(read.gap), label: read.reached ? 'Objectif atteint' : `Jusqu’à ${withUnit(read.goal, unit)}`, tone: (read.reached ? 'ok' : 'warn') as WhereTone, onPress: () => setSheet('objective') }] : []),
    { key: 'count', value: String(read.count), label: read.count > 1 ? 'Relevés faits' : 'Relevé fait', tone: 'plain', onPress: () => setFacts({ title: 'Mes relevés', list: readFacts() }) },
  ];
  const slotHours = task.trackingType === 'valeur_simple' && entryTypeOf(task) === 'programmee' ? entryTimesOf(task) : [];
  const amountChips = [...(amount?.today.target && !down ? [`${withUnit(amount.today.target, unit)} par jour`] : []), ...(counting && amount?.goal ? [`${withUnit(amount.goal, unit)} en tout`] : []), ...(reading && task.targetValue ? [`Objectif ${withUnit(task.targetValue, unit)}`] : []), ...slotHours, ...(windows.length ? [hoursText] : [])];
  const boardWidgets: Widget[] = level === 'sans_suivi' ? [] : (board?.widgets ?? []).map(({ facts: list, date: on, ...w }) => ({ ...w, onPress: list ? () => setFacts(list) : on ? () => setDate(on) : undefined }));
  const chips = board ? [...board.chips, ...(times.length ? times : windows.length ? [hoursText] : [])] : counting || reading ? (amountChips.length ? amountChips : ['Sans objectif chiffré']) : times.length ? times : [hoursText];
  const widgets: Widget[] = board ? boardWidgets : reading ? readWidgets : counting ? amountWidgets : level === 'sans_suivi' ? [] : [
    { key: 'missed', value: String(model.missed.length), label: 'Pas faites', tone: model.missed.length ? (judged ? 'bad' : 'plain') : 'ok', onPress: model.missed.length ? () => setFacts({ title: 'Pas faites', list: model.missed }) : undefined },
    ...(times.length || model.late.length ? [{ key: 'late', value: String(model.late.length), label: 'Faites en retard', tone: (model.late.length ? (judged ? 'warn' : 'plain') : 'ok') as WhereTone, onPress: model.late.length ? () => setFacts({ title: 'Faites en retard', list: model.late }) : undefined }] : []),
    ...(model.weak ? [{ key: 'weak', value: model.weak.time, label: 'Ton heure fragile', tone: (judged ? 'warn' : 'plain') as WhereTone, onPress: () => setFacts({ title: `Ton heure fragile : ${model.weak!.time}`, list: model.weak!.facts, intro: 'C’est à cette heure que tu as eu le plus d’écarts.' }) }] : []),
    { key: 'best', value: model.best ? `${model.best.count} j` : '0 j', label: 'Ta meilleure série', tone: model.best ? 'ok' : 'plain', onPress: model.best ? () => setFacts({ title: 'Ta meilleure série', list: [], intro: seriesIntro(model.best!) }) : undefined },
  ];
  const windowsList: { title: string; links: { icon: IconName; label: string; onPress: () => void }[] }[] = [
    { title: 'Comprendre', links: [
      { icon: 'stats-chart-outline', label: 'Comprendre mes résultats', onPress: () => setSheet('periods') },
      { icon: 'grid-outline', label: 'Tableau détaillé', onPress: onDetails ?? (() => setSheet('details')) },
    ] },
    { title: 'Agir', links: [
      ...(reading || live ? [] : [{ icon: 'calendar-outline' as const, label: 'Déclarer une autre date', onPress: () => { setDeclareOn(today); setSheet('declare'); } }]),
      { icon: 'time-outline', label: 'Heures et plages', onPress: () => setSheet('hours') },
      ...(relapse ? [] : [{ icon: 'flag-outline' as const, label: 'Objectif', onPress: () => setSheet('objective') }]),
      { icon: 'speedometer-outline', label: 'Suivi et seuil', onPress: () => setSheet('threshold') },
    ] },
    { title: 'Gérer', links: [
      { icon: 'albums-outline', label: 'Résumé et actions', onPress: () => router.push({ pathname: '/(tabs)/mesling', params: { summary: task.id } } as never) },
      { icon: 'link-outline', label: 'Combiner', onPress: onCombine },
      { icon: 'color-palette-outline', label: 'Couleur', onPress: onColor },
      { icon: 'share-social-outline', label: 'Partager', onPress: onInvite },
      { icon: 'image-outline', label: 'Photo de la Ling', onPress: () => router.push({ pathname: '/Parameters', params: { taskId: task.id } } as never) },
      { icon: paused ? 'play-circle-outline' : 'pause-circle-outline', label: paused ? 'Reprendre' : 'Mettre en pause', onPress: () => setSheet('pause') },
      { icon: 'checkmark-done-outline', label: 'Clôturer', onPress: () => setSheet('close') },
    ] },
  ];

  return (
    <View style={{ gap: 12 }}>
      <Press accessibilityRole="button" accessibilityLabel="Mon engagement. Modifier" onPress={() => setSheet('engagement')} style={st.gold}>
        <View style={st.between}><Text style={st.goldK}>MON ENGAGEMENT</Text><View style={st.goldPill}><Text style={st.goldPillT}>{dayOfEngagement(task, today)}</Text></View></View>
        <Text style={st.goldTitle}>{task.title}{times.length > 1 ? `, ${times.length} fois par jour` : ''}</Text>
        <View style={st.goldRow}>
          {chips.map((time) => <View key={time} style={st.goldChip}><Text style={st.goldChipT}>{time}</Text></View>)}
        </View>
        <Text style={st.goldS}>{[rule, plannedDaysText(task, today), counting && !down && task.rhythmCarry !== undefined ? (task.rhythmCarry ? 'Ce qui manque se rattrape' : 'Un jour raté reste raté') : null].filter(Boolean).join(' · ')}</Text>
        <Text style={st.goldS}>{`${formatHumanDate(task.startDate)} → ${task.endDate ? formatHumanDate(task.endDate) : 'sans fin'} · Suivi ${FOLLOW_LEVELS.find((l) => l.id === level)?.label.toLowerCase() ?? ''}`}</Text>
        {paused ? <Text style={[st.goldS, { color: GOLD }]}>En pause : ces jours ne comptent pas.</Text> : null}
      </Press>

      {oneTime ? (
        <View style={st.card}>
          <Text style={st.k}>OÙ J’EN SUIS</Text>
          <View style={st.widgets}>
            <Press accessibilityRole="button" disabled={!oneTime.done.length} onPress={() => setDate(oneTime.done[oneTime.done.length - 1])} style={st.widget}>
              <View style={[st.square, { backgroundColor: TONES[oneTime.tone].bg, borderColor: TONES[oneTime.tone].fg }]}><Ionicons name={oneTime.tone === 'ok' ? 'checkmark' : oneTime.tone === 'bad' ? 'close' : 'time-outline'} size={32} color={TONES[oneTime.tone].fg} /></View>
              <Text style={st.widgetL}>{oneTime.head}{oneTime.done.length ? ` le ${formatHumanDate(oneTime.done[oneTime.done.length - 1])}` : ''}</Text>
            </Press>
            {oneTime.daysLeft != null && !oneTime.done.length ? (
              <View style={st.widget}>
                <View style={[st.square, { backgroundColor: TONES.plain.bg, borderColor: TONES.plain.fg }]}><Text style={[st.squareT, { color: TONES.plain.fg }]}>{oneTime.daysLeft}</Text></View>
                <Text style={st.widgetL}>{oneTime.daysLeft === 0 ? 'C’est le dernier jour' : `jour${oneTime.daysLeft > 1 ? 's' : ''} pour le faire`}</Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {showNumbers && !once && !reading ? <WhereIAmCard task={task} rows={rows} days={days} level={level} /> : null}

      {showNumbers && !once && widgets.length && (board || counting || reading || days.some((d) => d.closed && d.progress != null)) ? (
        <View style={st.widgets}>
          {widgets.map((w) => (
            <Press key={w.key} accessibilityRole="button" accessibilityLabel={`${w.value} ${w.label}`} disabled={!w.onPress} onPress={w.onPress} style={st.widget}>
              <View style={[st.square, { backgroundColor: TONES[w.tone].bg, borderColor: TONES[w.tone].fg }]}><Text numberOfLines={1} adjustsFontSizeToFit style={[st.squareT, { color: TONES[w.tone].fg }]}>{w.value}</Text></View>
              <Text style={st.widgetL}>{w.label}</Text>
            </Press>
          ))}
        </View>
      ) : null}

      {showNumbers && board?.detail && level !== 'sans_suivi' ? (
        <View style={st.card}>
          <Text style={st.k}>{board.detail.title.toUpperCase()}</Text>
          {board.detail.lines.map((line, index) => (
            <View key={`${line.label}${index}`} style={st.between}><Text style={[st.body, { flex: 1 }]}>{line.label}</Text><Text style={[st.factT, { color: TONES[judged ? line.tone : 'plain'].fg }]}>{line.value}</Text></View>
          ))}
        </View>
      ) : null}

      {withoutCalendar(task) ? null : <OccurrenceCalendar task={task} days={calendarDays} once={once} level={once || reading ? 'libre' : level} onDay={setDate} />}

      <View style={st.card}>
        <Text style={st.k}>AUTRES FENÊTRES</Text>
        {windowsList.map((group) => (
          <View key={group.title} style={{ gap: 8 }}>
            <Text style={st.group}>{group.title}</Text>
            <View style={st.links}>
              {group.links.map((link) => (
                <Press key={link.label} accessibilityRole="button" onPress={link.onPress} style={st.link}>
                  <Ionicons name={link.icon} size={18} color={p.primary} /><Text style={st.linkT}>{link.label}</Text>
                </Press>
              ))}
            </View>
          </View>
        ))}
      </View>

      <OptionsSheet visible={sheet === 'engagement'} onClose={close} title="Mon engagement">
        <OptionLink icon="time-outline" label="Heures et plages" hint={hoursText} onPress={() => setSheet('hours')} />
        <OptionLink icon="speedometer-outline" label="Suivi et seuil" hint={FOLLOW_LEVELS.find((l) => l.id === level)?.label} onPress={() => setSheet('threshold')} />
        {relapse ? null : <OptionLink icon="flag-outline" label="Objectif" hint={plannedDaysText(task, today)} onPress={() => setSheet('objective')} />}
        <OptionLink icon="calendar-outline" label="Jours et période" hint={`${formatHumanDate(task.startDate)} → ${task.endDate ? formatHumanDate(task.endDate) : 'sans fin'}`} onPress={() => { close(); router.push(settingsRoute(task) as never); }} />
      </OptionsSheet>
      <OptionsSheet visible={!!facts} onClose={() => setFacts(null)} title={facts?.title ?? ''}>
        <View style={{ gap: 4 }}>
          {facts?.intro ? <Text style={st.body}>{facts.intro}</Text> : null}
          {[...(facts?.list ?? [])].reverse().slice(0, 60).map((fact, index) => (
            <Press key={`${fact.date}${fact.time}${index}`} accessibilityRole="button" onPress={() => { setFacts(null); setDate(fact.date); }} style={st.fact}>
              <View style={{ flex: 1 }}><Text style={st.factT}>{formatHumanDate(fact.date)}{fact.time ? ` · ${fact.time}` : ''}</Text><Text style={[st.muted, { color: TONES[judged ? fact.tone : 'plain'].fg }]}>{fact.text}</Text></View>
              <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
            </Press>
          ))}
        </View>
      </OptionsSheet>
      <OptionsSheet visible={sheet === 'declare'} onClose={close} title="Déclarer une autre date">
        <View style={{ gap: 10 }}>
          <Text style={st.body}>Quel jour veux-tu déclarer ?</Text>
          <DateInput value={declareOn} onChangeText={setDeclareOn} min={task.startDate} max={today} accessibilityLabel="Jour à déclarer" style={st.input} />
          <Press accessibilityRole="button" disabled={!declareOn || declareOn > today || declareOn < task.startDate} onPress={() => { close(); open(declareOn); }} style={st.primary}><Text style={st.primaryT}>Continuer</Text></Press>
        </View>
      </OptionsSheet>
      <OptionsSheet visible={sheet === 'pause'} onClose={close} title={paused ? 'Reprendre cette Ling ?' : 'Mettre en pause ?'}>
        <View style={{ gap: 10 }}>
          <Text style={st.body}>{paused ? 'Les jours comptent de nouveau à partir d’aujourd’hui.' : 'Les jours de pause ne comptent ni comme tenus, ni comme ratés. Tu peux reprendre quand tu veux.'}</Text>
          <Press accessibilityRole="button" onPress={() => void togglePause()} style={st.primary}><Text style={st.primaryT}>{paused ? 'Reprendre' : 'Mettre en pause'}</Text></Press>
        </View>
      </OptionsSheet>
      <FocusDetails visible={sheet === 'details'} title="Tableau détaillé" onClose={close}>
        {details ? details(close) : <ExecutionFocusDashboard task={task} executions={rows} onDeclare={(on, time) => { close(); open(on, time); }}
          onReport={(executionId) => { close(); router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId } } as never); }} />}
      </FocusDetails>
      <HoursSheet task={task} visible={sheet === 'hours'} onClose={close} />
      <ThresholdSheet task={task} settings={settings} visible={sheet === 'threshold'} onClose={close} />
      <ObjectiveSheet task={task} rows={rows} visible={sheet === 'objective'} onClose={close} />
      <PeriodSheet task={task} rows={rows} visible={sheet === 'periods'} onClose={close} startAt="months" />
      <LingClosureSheet task={task} visible={sheet === 'close'} onClose={close} />
      <DateSheet task={task} date={date} rows={rows} onClose={() => setDate(null)} onDeclareDay={!live && date && date <= today ? () => { const on = date; setDate(null); open(on); } : undefined} />
    </View>
  );
}

const GOLD = '#F3CB6E';
const st = StyleSheet.create({
  gold: { backgroundColor: '#14213D', borderColor: '#E7B93B', borderRadius: 18, borderWidth: 1.5, gap: 9, padding: 15 },
  goldK: { color: GOLD, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  goldPill: { backgroundColor: '#E7B93B', borderRadius: 99, paddingHorizontal: 11, paddingVertical: 3 },
  goldPillT: { color: '#1A1405', fontSize: 13, fontWeight: '800' },
  goldTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', lineHeight: 25 },
  goldRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  goldChip: { borderColor: '#E7B93B', borderRadius: 10, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 5 },
  goldChipT: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  goldS: { color: '#D5DBE8', fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  between: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  widgets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  widget: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, flexBasis: '46%', flexGrow: 1, gap: 8, minWidth: 0, padding: 13 },
  square: { alignItems: 'center', borderRadius: 16, borderWidth: 1.5, height: 66, justifyContent: 'center', minWidth: 74, paddingHorizontal: 10 },
  squareT: { fontSize: 27, fontWeight: '800' },
  widgetL: { color: p.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 11, padding: 14 },
  k: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  group: { color: p.textSecondary, fontSize: 13.5, fontWeight: '800' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 12, flexBasis: '46%', flexDirection: 'row', flexGrow: 1, gap: 8, minHeight: 50, minWidth: 0, paddingHorizontal: 11, paddingVertical: 8 },
  linkT: { color: p.text, flex: 1, fontSize: 14, fontWeight: '700', lineHeight: 18 },
  body: { color: p.text, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  muted: { fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
  fact: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 8, minHeight: 54, paddingVertical: 8 },
  factT: { color: p.text, fontSize: 15, fontWeight: '800' },
  input: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 16, minHeight: 50, paddingHorizontal: 13 },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 52 },
  primaryT: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
