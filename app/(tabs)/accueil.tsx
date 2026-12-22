import { cardLook } from '@/components/kit/elevation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AliveFlame, AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Rect, Stop } from 'react-native-svg';

import { AlertsSheet, type AlertItem } from '@/components/AlertsSheet';
import { QuickAddFab } from '@/components/QuickAddFab';
import { QuickSmartInput } from '@/components/intelligence/QuickSmartInput';
import { ProfileMenu } from '@/components/ProfileMenu';
import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { Ring } from '@/components/kit/Ring';
import { WidgetAction, WidgetBars, WidgetCard, WidgetHint, WidgetLabel, WidgetRing, WidgetRow, WidgetSpark, WidgetTiles, WidgetValue } from '@/components/widgets/Widgets';
import { showsWidgets } from '@/utils/homeLayout';
import { SimpleHome } from '@/components/day/SimpleHome';
import { useTrackingLevel } from '@/utils/trackingLevel';
import { weekDates, weekMarks } from '@/utils/simpleWeek';
import { DayBreakdownSheet } from '@/components/day/DayBreakdownSheet';
import { useAuth } from '@/providers/AuthProvider';
import { isReportOpened, subscribeLingReports, subscribeOpenedReports, type LingReportItem } from '@/services/reportsInboxService';
import { subscribeAllExecutions, subscribeTasks, subscribeTasksForDate } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { classifyDailyTasks } from '@/utils/dailyProgress';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { hasClosureReport } from '@/utils/lingOutcome';
import { calculateDayScore, defaultDayScoreSettings } from '@/utils/dayScore';
import { useDaySettings } from '@/components/day/useDaySettings';
import { globalThreshold, isValidated } from '@/utils/dayValidation';
import { executionRoute } from '@/utils/executionNavigation';
import { unpinWindow, usePinnedWindows, useRecentWindows, windowTarget } from '@/utils/pinnedWindows';
import { logAppError } from '@/utils/logger';
import type { Execution, Task } from '@/utils/types';

const BANNER_KEY = '@ling_day_banner';
const COVER_H = 132;
const GOOD = '#2E8B57';
const BAD = '#C23B4E';

const fmtDelay = (min: number) => (min < 60 ? `${Math.max(1, Math.round(min))} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} j`);
const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;

export default function AccueilScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level: displayLevel } = useTrackingLevel();
  const { width } = useWindowDimensions();
  const { user, loading: authLoading } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [todayTasks, setTodayTasks] = useState<Task[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const daySettings = useDaySettings();
  const [breakdownDay, setBreakdownDay] = useState<string | null>(null);
  const GOAL = globalThreshold(daySettings);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [reports, setReports] = useState<LingReportItem[]>([]);
  const [, setOpenedTick] = useState(0);
  const [cover, setCover] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [coverMenu, setCoverMenu] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const recents = useRecentWindows();
  const pins = usePinnedWindows();
  const [scrollY] = useState(() => new Animated.Value(0));
  const today = todayKey();

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  useEffect(() => { AsyncStorage.getItem(BANNER_KEY).then((v) => { if (v) setCover(v); }).catch(() => undefined); }, []);
  useEffect(() => {
    if (authLoading || !user) return undefined;
    const stops = [
      subscribeTasksForDate(today, setTodayTasks, (e) => logAppError('Accueil.tasksForDate', e)),
      subscribeTasks(setAllTasks, (e) => logAppError('Accueil.tasks', e)),
      subscribeAllExecutions(setExecutions, (e) => logAppError('Accueil.executions', e)),
      subscribeLingReports(setReports, (e) => logAppError('Accueil.reports', e)),
      subscribeOpenedReports(() => setOpenedTick((n) => n + 1)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [authLoading, today, user]);

  const name = useMemo(() => {
    const raw = user?.displayName?.trim() || user?.email?.split('@')[0]?.trim() || 'vous';
    const first = raw.split(/\s+/)[0] ?? raw;
    return first.charAt(0).toUpperCase() + first.slice(1);
  }, [user?.displayName, user?.email]);

  const classified = useMemo(() => classifyDailyTasks(todayTasks, executions, now).slice()
    .sort((a, b) => a.scheduleDate.getTime() - b.scheduleDate.getTime() || a.task.title.localeCompare(b.task.title)), [todayTasks, executions, now]);
  const count = (kind: string) => classified.filter((c) => c.statusKind === kind).length;
  const counts = { done: count('done'), progress: count('progress'), upcoming: count('upcoming'), late: count('late') };

  const minute = Math.floor(now.getTime() / 60000);
  const scores = useMemo(() => {
    const at = new Date(minute * 60000);
    return Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i - 13);
      return calculateDayScore(allTasks, executions, date, defaultDayScoreSettings, at);
    });
  }, [allTasks, executions, minute, today]);
  const todayScore = scores[13];
  const rhythm = todayScore?.rhythm ?? null;
  const series = scores.map((s) => (s.rhythm ?? s.progress));
  const known = series.filter((v): v is number => v != null);
  const average = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
  const headline = rhythm != null ? Math.round(rhythm) : average;

  const gap = useMemo(() => {
    const e = todayScore?.entries ?? [];
    const possible = e.reduce((a, x) => a + x.weight, 0);
    if (!possible) return null;
    const expected = e.reduce((a, x) => a + x.weight * Math.min(1, x.target > 0 ? x.expected / x.target : 0), 0) / possible * 100;
    const actual = e.reduce((a, x) => a + x.points, 0) / possible * 100;
    return Math.round(actual - expected);
  }, [todayScore]);

  const nextItem = classified.find((c) => c.statusKind === 'upcoming' && c.scheduleDate.getTime() > now.getTime())
    ?? classified.find((c) => c.statusKind === 'late');
  const nextDiff = nextItem ? Math.round((nextItem.scheduleDate.getTime() - now.getTime()) / 60000) : 0;
  const todo = classified.filter((c) => c.statusKind === 'late' || c.statusKind === 'progress').slice(0, 3);
  const unread = reports.filter((r) => !isReportOpened(r.id));

  const periods = [
    { label: 'Matin', from: 0, to: 12 }, { label: 'Midi', from: 12, to: 18 }, { label: 'Soir', from: 18, to: 24 },
  ].map((d) => {
    const items = classified.filter((c) => c.scheduleDate.getHours() >= d.from && c.scheduleDate.getHours() < d.to);
    const done = items.filter((c) => c.statusKind === 'done').length;
    return { ...d, done, total: items.length };
  });

  const alerts: AlertItem[] = useMemo(() => {
    const out: AlertItem[] = [];
    for (const c of classified) {
      if (c.statusKind === 'late') out.push({ id: 'l' + c.task.id, title: c.task.title, subtitle: `En retard de ${fmtDelay((now.getTime() - c.scheduleDate.getTime()) / 60000)}`, tone: 'bad', onPress: () => router.push(executionRoute(c.task, { openExecution: true }) as never) });
      else if (c.statusKind === 'upcoming' && c.scheduleDate.getTime() - now.getTime() < 3_600_000) out.push({ id: 'u' + c.task.id, title: c.task.title, subtitle: `À ${clock(c.scheduleDate)}`, tone: 'warn', onPress: () => router.push(executionRoute(c.task, { openExecution: true }) as never) });
    }
    const today = todayKey();
    for (const task of allTasks) if (!task.archived && hasClosureReport(task) && task.endDate < today && task.endDate >= addDays(today, -14))
      out.push({ id: 'c' + task.id, title: task.title, subtitle: 'Terminée : voir le rapport de clôture', tone: 'info', onPress: () => router.push({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } } as never) });
    if (unread.length) out.push({ id: 'r', title: `${unread.length} rapport${unread.length > 1 ? 's' : ''} à lire`, tone: 'info', onPress: () => router.push('/(tabs)/executions' as never) });
    return out;
  }, [classified, now, router, allTasks, unread.length]);

  const pickCover = async () => {
    setCoverMenu(false);
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, base64: true });
      if (r.canceled || !r.assets?.[0]) return;
      const a = r.assets[0];
      const uri = a.base64 ? `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}` : a.uri;
      setCover(uri);
      await AsyncStorage.setItem(BANNER_KEY, uri);
    } catch { /* annulé */ }
  };
  const removeCover = async () => { setCoverMenu(false); setCover(null); await AsyncStorage.removeItem(BANNER_KEY).catch(() => undefined); };

  const compactH = insets.top + 58;
  const coverH = scrollY.interpolate({ inputRange: [0, COVER_H - compactH], outputRange: [COVER_H + insets.top, compactH], extrapolate: 'clamp' });
  const bigOpacity = scrollY.interpolate({ inputRange: [0, 70], outputRange: [1, 0], extrapolate: 'clamp' });
  const smallOpacity = scrollY.interpolate({ inputRange: [60, 130], outputRange: [0, 1], extrapolate: 'clamp' });

  // courbe 14 jours
  const cw = Math.max(260, width - 64), ch = 90;
  const pts = series.map((v, i) => (v == null ? null : { x: 6 + (i / 13) * (cw - 12), y: ch - 8 - (Math.min(100, v) / 100) * (ch - 20) }));
  let path = '';
  let pen = false;
  for (const pt of pts) {
    if (!pt) { pen = false; continue; }
    path += `${pen ? 'L' : 'M'}${pt.x.toFixed(1)},${pt.y.toFixed(1)} `;
    pen = true;
  }
  const goalY = ch - 8 - (GOAL / 100) * (ch - 20);

  const goTo = (c: (typeof classified)[number]) => router.push(executionRoute(c.task, { openExecution: true }) as never);
  const simple = displayLevel === 'simple';
  const week = useMemo(() => (simple ? weekMarks(allTasks, executions, today, new Date(minute * 60000), today, GOAL) : []), [simple, allTasks, executions, today, minute, GOAL]);
  const cap = (v: number | null) => (v == null ? '—' : `${v} %`);

  // Affichage « Widgets » : série de jours tenus et barres des 7 derniers jours, calculées depuis les scores.
  const dayValues = scores.map((item) => item.rhythm ?? item.progress ?? 0);
  const streak = (() => {
    let count = 0;
    for (let index = dayValues.length - 1; index >= 0; index -= 1) {
      if (isValidated(dayValues[index], GOAL)) count += 1; else break;
    }
    return count;
  })();
  const weekValues = dayValues.slice(-7);
  const weekLabels = Array.from({ length: 7 }, (_, index) => ['D', 'L', 'M', 'M', 'J', 'V', 'S'][new Date(`${addDays(today, index - 6)}T12:00:00`).getDay()]);

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        contentContainerStyle={{ paddingTop: COVER_H + insets.top + 12, paddingBottom: insets.bottom + 150, paddingHorizontal: 14, gap: 12 }}
      >
        {simple ? (
          <>
          <SimpleHome
            done={counts.done}
            total={classified.length}
            next={nextItem ? { id: nextItem.task.id, title: nextItem.task.title, timeLabel: clock(nextItem.scheduleDate) } : undefined}
            todo={classified.filter((c) => c.statusKind !== 'done').slice(0, 2).map((c) => ({ id: c.task.id, title: c.task.title, timeLabel: clock(c.scheduleDate) }))}
            week={week}
            weekDates={weekDates(today)}
            onDay={setBreakdownDay}
            weekDone={week.filter((m) => m === 'y').length}
            weekTotal={week.filter((m) => m === 'y' || m === 'o' || m === 'n').length}
            onOpen={(id) => { const c = classified.find((x) => x.task.id === id); if (c) goTo(c); }}
            onAll={() => router.push('/(tabs)/journee' as never)}
          />
          <DayBreakdownSheet date={breakdownDay} tasks={allTasks} executions={executions} onClose={() => setBreakdownDay(null)} />
          </>
        ) : <>
        {showsWidgets ? (
          <>
            <WidgetCard label="Aujourd’hui">
              <WidgetRow>
                <WidgetRing value={headline ?? 0} size={96} stroke={10} text={headline == null ? '—' : `${headline} %`} caption="du jour" />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <WidgetLabel>{nextItem ? 'PROCHAINE ACTION' : 'JOURNÉE'}</WidgetLabel>
                  <Text numberOfLines={2} style={styles.nextTitle}>{nextItem ? nextItem.task.title : 'Rien de prévu'}</Text>
                  <WidgetHint color={nextItem?.statusKind === 'late' ? BAD : undefined}>
                    {nextItem ? (nextItem.statusKind === 'late' ? `En retard de ${fmtDelay(-nextDiff)}` : `${clock(nextItem.scheduleDate)} · dans ${fmtDelay(nextDiff)}`) : `Objectif ${GOAL} %`}
                  </WidgetHint>
                  {nextItem ? <WidgetAction icon="play" label="Lancer" onPress={() => goTo(nextItem)} /> : null}
                </View>
              </WidgetRow>
            </WidgetCard>

            <WidgetRow style={{ alignItems: 'stretch' }}>
              <WidgetCard label={`Rythme sur 14 jours : ${headline ?? 0} %`} onPress={() => router.push('/(tabs)/executions' as never)}>
                <WidgetLabel>Rythme · 14 jours</WidgetLabel>
                <WidgetValue>{headline == null ? '—' : `${headline} %`}</WidgetValue>
                <WidgetSpark points={dayValues} />
              </WidgetCard>
              <WidgetCard label={`Série en cours : ${streak} jours`}>
                <WidgetRow style={{ gap: 6 }}>
                  <WidgetLabel>Série en cours</WidgetLabel>
                  {streak > 0 ? <AliveFlame size={13} /> : null}
                </WidgetRow>
                <WidgetValue color={streak > 0 ? GOOD : undefined}>{streak} j</WidgetValue>
                <WidgetHint>{streak > 0 ? `Objectif ${GOAL} % tenu` : `Sous l’objectif de ${GOAL} %`}</WidgetHint>
              </WidgetCard>
            </WidgetRow>

            <WidgetTiles items={[
              { key: 'done', value: String(counts.done), label: 'Tenus', color: GOOD, onPress: () => router.push('/(tabs)/journee' as never) },
              { key: 'upcoming', value: String(counts.upcoming + counts.progress), label: 'À venir', onPress: () => router.push('/(tabs)/journee' as never) },
              { key: 'late', value: String(counts.late), label: 'En retard', color: counts.late ? BAD : undefined, onPress: () => router.push('/(tabs)/journee' as never) },
            ]} />

            <WidgetCard label="Cette semaine">
              <WidgetLabel>Cette semaine</WidgetLabel>
              <WidgetBars values={weekValues} labels={weekLabels} />
            </WidgetCard>
          </>
        ) : null}

        {!showsWidgets && nextItem ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>Prochaine action</Text>
            <View style={styles.nextRow}>
              <Ring value={nextItem.statusKind === 'late' ? 100 : Math.max(4, 100 - Math.min(100, nextDiff / 60 * 100))} size={64} stroke={6} showValue={false} color={nextItem.statusKind === 'late' ? BAD : p.primary} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.nextTitle}>{nextItem.task.title}</Text>
                <Text style={[styles.nextSub, nextItem.statusKind === 'late' && { color: BAD }]}>
                  {nextItem.statusKind === 'late' ? `En retard de ${fmtDelay(-nextDiff)}` : `Dans ${fmtDelay(nextDiff)} · ${clock(nextItem.scheduleDate)}`}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Lancer ${nextItem.task.title}`} onPress={() => goTo(nextItem)} style={styles.launch}>
                <Ionicons name="play" size={14} color={p.primaryText} /><Text style={styles.launchText}>Lancer</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {recents.length ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>Reprendre</Text>
            {recents.map((w) => (
              <Pressable key={w.key} accessibilityRole="button" onPress={() => router.push(windowTarget(w) as never)} style={styles.recent}>
                <View style={styles.recentIcon}><Ionicons name={(w.icon as keyof typeof Ionicons.glyphMap) ?? 'albums-outline'} size={16} color={p.primary} /></View>
                <Text numberOfLines={1} style={styles.recentTitle}>{w.title}{w.subtitle ? ` · ${w.subtitle}` : ''}</Text>
                <Ionicons name="chevron-forward" size={15} color={p.textMuted} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {pins.length ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>Épinglés</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {pins.map((w) => (
                <Pressable key={w.key} accessibilityRole="button" onPress={() => router.push(windowTarget(w) as never)} onLongPress={() => unpinWindow(w.key)} delayLongPress={500} style={styles.pinTile}>
                  <View style={styles.recentIcon}><Ionicons name={(w.icon as keyof typeof Ionicons.glyphMap) ?? 'albums-outline'} size={16} color={p.primary} /></View>
                  <Text numberOfLines={1} style={styles.pinTitle}>{w.title}</Text>
                  <Text numberOfLines={1} style={styles.pinSub}>{w.follow ? 'période en cours' : w.subtitle ?? ' '}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.pinHint}>Appui long sur une tuile pour retirer l’épingle.</Text>
          </View>
        ) : null}

        {classified.length ? (
          <View style={styles.card}>
            <View style={styles.headRow}><Text style={styles.eyebrow}>Ruban du jour</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/journee' as never)}><Text style={styles.link}>Ma journée ›</Text></Pressable></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
              {(() => {
                const nodes: React.ReactNode[] = [];
                let placed = false;
                classified.forEach((c) => {
                  if (!placed && c.scheduleDate.getTime() > now.getTime()) {
                    placed = true;
                    nodes.push(<View key="now" style={styles.nowWrap}><View style={styles.nowLine} /><Text style={styles.nowText}>maintenant</Text></View>);
                  }
                  const color = c.statusKind === 'done' ? GOOD : c.statusKind === 'late' ? BAD : c.statusKind === 'progress' ? p.info : p.primary;
                  nodes.push(
                    <Pressable key={c.task.id} accessibilityRole="button" onPress={() => goTo(c)} style={styles.tick}>
                      <View style={[styles.dot, { backgroundColor: color }]} />
                      <Text style={styles.tickTime}>{clock(c.scheduleDate)}</Text>
                      <Text numberOfLines={1} style={styles.tickTitle}>{c.task.title}</Text>
                    </Pressable>,
                  );
                });
                if (!placed) nodes.push(<View key="now" style={styles.nowWrap}><View style={styles.nowLine} /><Text style={styles.nowText}>maintenant</Text></View>);
                return nodes;
              })()}
            </ScrollView>
          </View>
        ) : null}

        {showsWidgets ? null : <View style={styles.card}>
          <Text style={styles.eyebrow}>Rythme de respect de mes engagements</Text>
          <View style={styles.bigRow}>
            <Text style={styles.bigNum}>{cap(headline)}</Text>
            <Text style={styles.bigSub}>{rhythm != null ? "aujourd'hui" : 'moyenne sur 14 jours'} · objectif {GOAL} %</Text>
          </View>
          <Svg width="100%" height={ch} viewBox={`0 0 ${cw} ${ch}`}>
            <Line x1={0} x2={cw} y1={goalY} y2={goalY} stroke={p.border} strokeWidth={1} strokeDasharray="4 4" />
            {path ? <Path d={path.trim()} fill="none" stroke={p.primary} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" /> : null}
            {pts.map((pt, i) => (pt ? <Circle key={i} cx={pt.x} cy={pt.y} r={i === 13 ? 4 : 2} fill={p.primary} /> : null))}
          </Svg>
          <View style={styles.axis}><Text style={styles.axisT}>il y a 14 j</Text><Text style={styles.axisT}>aujourd'hui</Text></View>
        </View>}

        <View style={styles.card}>
          <Text style={styles.eyebrow}>Avance ou retard sur mon rythme</Text>
          {gap == null ? <Text style={styles.muted}>Pas encore d'engagement attendu aujourd'hui.</Text> : (
            <>
              <Text style={[styles.gapNum, { color: gap >= 0 ? GOOD : BAD }]}>{gap > 0 ? `+${gap}` : gap} pts <Text style={styles.gapLbl}>{gap > 0 ? 'en avance' : gap < 0 ? 'en retard' : 'pile dans le rythme'}</Text></Text>
              <View style={styles.gauge}>
                <View style={styles.gaugeMid} />
                <View style={[styles.gaugeFill, gap >= 0 ? { left: '50%', width: `${Math.min(50, gap / 2)}%`, backgroundColor: GOOD } : { right: '50%', width: `${Math.min(50, -gap / 2)}%`, backgroundColor: BAD }]} />
              </View>
              <View style={styles.axis}><Text style={styles.axisT}>retard</Text><Text style={styles.axisT}>avance</Text></View>
            </>
          )}
        </View>

        {showsWidgets ? null : <View style={styles.counters}>
          {([['done', 'Réalisées', GOOD], ['progress', 'En cours', p.info], ['upcoming', 'À venir', p.primary], ['late', 'En retard', BAD]] as const).map(([k, l, c]) => (
            <Pressable key={k} accessibilityRole="button" onPress={() => router.push('/(tabs)/journee' as never)} style={styles.counter}>
              <Text style={[styles.cNum, { color: c }]}>{counts[k]}</Text><Text style={styles.cLbl}>{l}</Text>
            </Pressable>
          ))}
        </View>}

        {showsWidgets ? null : <View style={styles.periods}>
          {periods.map((d) => (
            <View key={d.label} style={styles.period}><Text style={styles.cLbl}>{d.label}</Text><Text style={styles.pVal}>{d.done}/{d.total}</Text></View>
          ))}
        </View>}

        <View style={styles.card}>
          <Text style={styles.eyebrow}>14 derniers jours</Text>
          <View style={styles.heat}>
            {series.map((v, i) => (
              <View key={i} style={[styles.heatCell, { backgroundColor: v == null ? p.surfaceSecondary : isValidated(v, GOAL) ? GOOD : v >= 50 ? p.primary : BAD, opacity: v == null ? 1 : 0.35 + Math.min(1, v / 100) * 0.65 }]} />
            ))}
          </View>
        </View>

        {todo.length ? (
          <View style={styles.card}>
            <View style={styles.headRow}><Text style={styles.eyebrow}>À faire</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/journee' as never)}><Text style={styles.link}>Tout voir ›</Text></Pressable></View>
            {todo.map((c) => (
              <Pressable key={c.task.id} accessibilityRole="button" onPress={() => goTo(c)} style={styles.todoRow}>
                <View style={[styles.dot, { backgroundColor: c.statusKind === 'late' ? BAD : p.info }]} />
                <Text numberOfLines={1} style={styles.todoTitle}>{c.task.title}</Text>
                <Text style={[styles.todoMeta, c.statusKind === 'late' && { color: BAD }]}>{c.statusKind === 'late' ? `retard ${fmtDelay((now.getTime() - c.scheduleDate.getTime()) / 60000)}` : 'en cours'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/executions' as never)} style={styles.card}>
          <View style={styles.headRow}><Text style={styles.eyebrow}>Rapports à lire</Text><Text style={styles.link}>{unread.length ? `${unread.length} non lu${unread.length > 1 ? 's' : ''}` : 'Tout est lu'} ›</Text></View>
          {unread.slice(0, 2).map((r) => <Text key={r.id} numberOfLines={1} style={styles.todoTitle}>{r.taskTitle} · {formatHumanDate(r.date)}</Text>)}
        </Pressable>

        <View style={styles.quick}>
          {([['construct-outline', 'Outils', '/QuickToolsScreen'], ['calendar-outline', 'Calendrier', '/LingCalendarScreen'], ['albums-outline', 'Combinaisons', '/CombinationsScreen'], ['add-circle-outline', 'Nouvelle Ling', '/NouvelleLing']] as const).map(([icon, label, href]) => (
            <Pressable key={label} accessibilityRole="button" onPress={() => router.push(href as never)} style={styles.quickBtn}>
              <Ionicons name={icon} size={22} color={p.primary} /><Text style={styles.quickText}>{label}</Text>
            </Pressable>
          ))}
        </View>
        </>}
      </Animated.ScrollView>

      <Animated.View style={[styles.cover, { height: coverH }]}>
        {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
            <Defs><LinearGradient id="g" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={p.primary} stopOpacity="1" /><Stop offset="1" stopColor={p.primary} stopOpacity="0.55" /></LinearGradient></Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#g)" />
          </Svg>
        )}
        <View style={styles.scrim} />
        <Animated.View style={[styles.big, { top: insets.top + 56, opacity: bigOpacity }]} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel="Ouvrir mon menu" onPress={() => setProfileOpen(true)} style={styles.helloRow}>
            <View style={styles.avatar}><Text style={styles.avatarT}>{name.charAt(0)}</Text></View>
            <View>
              <Text style={styles.hello}>Bonjour, {name}</Text>
              <Text style={styles.date}>{formatHumanDate(today)}</Text>
            </View>
          </Pressable>
        </Animated.View>
        <Animated.View style={[styles.small, { top: insets.top + 8, opacity: smallOpacity }]} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel="Ouvrir mon menu" onPress={() => setProfileOpen(true)} style={styles.helloRow}>
            <View style={styles.avatar}><Text style={styles.avatarT}>{name.charAt(0)}</Text></View>
            <Text style={styles.smallName}>{name}</Text>
          </Pressable>
          <Text style={styles.smallPct}>{simple ? `${counts.done}/${classified.length}` : cap(headline)}</Text>
        </Animated.View>
        <View style={[styles.topBtns, { top: insets.top + 6 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Alertes et rappels" onPress={() => setAlertsOpen(true)} style={styles.round}>
            <Ionicons name={alerts.length ? 'notifications' : 'notifications-outline'} size={19} color="#fff" />
            {alerts.length ? <View style={styles.badge}><Text style={styles.badgeT}>{alerts.length}</Text></View> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Couverture" onPress={() => setCoverMenu(true)} style={styles.round}>
            <Ionicons name="image-outline" size={19} color="#fff" />
          </Pressable>
        </View>
      </Animated.View>

      <AlertsSheet visible={alertsOpen} items={alerts.map((a) => ({ ...a, onPress: a.onPress ? () => { setAlertsOpen(false); a.onPress?.(); } : undefined }))} onClose={() => setAlertsOpen(false)} title="Alertes et rappels" />
      <ProfileMenu visible={profileOpen} onClose={() => setProfileOpen(false)} />
      <OptionsSheet visible={coverMenu} onClose={() => setCoverMenu(false)} title="Photo de couverture">
        <OptionLink icon="image-outline" label="Choisir une photo" onPress={pickCover} />
        {cover ? <OptionLink icon="trash-outline" label="Retirer la photo" onPress={removeCover} /> : null}
      </OptionsSheet>
      <QuickAddFab onTools={() => router.push('/QuickToolsScreen' as never)}>
        <QuickSmartInput tasks={allTasks} executions={executions} />
      </QuickAddFab>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: p.background },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', backgroundColor: p.primary },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  big: { position: 'absolute', left: 18, right: 18 },
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  date: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600', marginTop: 2 },
  heroPct: { color: '#fff', fontSize: 40, fontWeight: '800', marginTop: 14, letterSpacing: -1 },
  heroLbl: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.9)', letterSpacing: 0 },
  small: { position: 'absolute', left: 14, right: 110, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' },
  avatarT: { color: p.primary, fontWeight: '800', fontSize: 16 },
  smallName: { color: '#fff', fontWeight: '800', fontSize: 16, flex: 1 },
  smallPct: { color: '#fff', fontWeight: '800', fontSize: 16 },
  topBtns: { position: 'absolute', right: 12, flexDirection: 'row', gap: 8 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.30)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: BAD, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  badgeT: { color: '#fff', fontSize: 12, fontWeight: '800' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, gap: 8, ...cardLook(1) },
  eyebrow: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: p.primary, fontSize: 12.5, fontWeight: '700' },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nextTitle: { color: p.text, fontSize: 17, fontWeight: '800' },
  nextSub: { color: p.textSecondary, fontSize: 13, marginTop: 2, fontWeight: '600' },
  launch: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: p.primary, borderRadius: 999, paddingHorizontal: 14, height: 38 },
  launchText: { color: p.primaryText, fontWeight: '800', fontSize: 13 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38 },
  recentIcon: { width: 28, height: 28, borderRadius: 9, backgroundColor: p.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  recentTitle: { flex: 1, color: p.text, fontWeight: '700', fontSize: 13.5 },
  pinTile: { width: 128, backgroundColor: p.surfaceSecondary, borderRadius: 14, padding: 10, gap: 4 },
  pinTitle: { color: p.text, fontWeight: '800', fontSize: 12.5 },
  pinSub: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  pinHint: { color: p.textMuted, fontSize: 12 },
  tick: { width: 92, gap: 2, alignItems: 'flex-start', backgroundColor: p.surfaceSecondary, borderRadius: 12, padding: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  tickTime: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  tickTitle: { color: p.text, fontSize: 12, fontWeight: '700' },
  nowWrap: { alignItems: 'center', justifyContent: 'center', width: 54 },
  nowLine: { width: 2, flex: 1, backgroundColor: BAD, borderRadius: 1 },
  nowText: { color: BAD, fontSize: 12, fontWeight: '800', marginTop: 2 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  bigNum: { color: p.text, fontSize: 38, fontWeight: '800', letterSpacing: -1 },
  bigSub: { color: p.textMuted, fontSize: 12.5, flex: 1 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisT: { color: p.textMuted, fontSize: 12 },
  gapNum: { fontSize: 26, fontWeight: '800' },
  gapLbl: { fontSize: 13, fontWeight: '600', color: p.textSecondary },
  gauge: { height: 10, borderRadius: 5, backgroundColor: p.surfaceSecondary, overflow: 'hidden' },
  gaugeMid: { position: 'absolute', left: '50%', width: 2, top: 0, bottom: 0, backgroundColor: p.textMuted, zIndex: 2 },
  gaugeFill: { position: 'absolute', top: 0, bottom: 0 },
  muted: { color: p.textMuted, fontSize: 13 },
  counters: { flexDirection: 'row', gap: 8 },
  counter: { flex: 1, backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  cNum: { fontSize: 22, fontWeight: '800' },
  cLbl: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  periods: { flexDirection: 'row', gap: 8 },
  period: { flex: 1, backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  pVal: { color: p.text, fontWeight: '800', fontSize: 15 },
  heat: { flexDirection: 'row', gap: 4 },
  heatCell: { flex: 1, height: 26, borderRadius: 6 },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  todoTitle: { flex: 1, color: p.text, fontWeight: '700', fontSize: 14 },
  todoMeta: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  quick: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingVertical: 12, alignItems: 'center', gap: 4 },
  quickText: { color: p.text, fontSize: 12, fontWeight: '700' },
});
