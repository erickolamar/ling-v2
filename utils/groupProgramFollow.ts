/**
 * Suivi de groupe d'un programme à séances (maquette « Groupe Jeûne de 3 jours · Jour 2 »).
 * Logique pure, testée par scripts/test-group-program-follow.mjs.
 *
 * Une séance a une date, une heure de début et de fin. Chaque participant a au plus une
 * entrée par séance : heure réelle de lancement, minutes réalisées, état.
 * Retard = lancement réel − début prévu ; au-delà de la tolérance, le participant est « en retard ».
 */
export type ProgramFollowSession = {
  id: string;
  index: number;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
};
export type ProgramFollowEntry = {
  memberId: string;
  sessionId: string;
  /** Heure réelle de lancement, HH:mm. */
  startedAt: string;
  /** Minutes réalisées ; pour une séance en cours, calculées jusqu'à maintenant. */
  minutes: number;
  state: 'done' | 'running' | 'stopped';
  flag?: { at: string; text: string };
};
export type ProgramFollowMember = { id: string; name: string };
export type ProgramFollowInput = {
  sessions: ProgramFollowSession[];
  members: ProgramFollowMember[];
  entries: ProgramFollowEntry[];
  today: string;
  /** Heure actuelle HH:mm. */
  now: string;
  toleranceMinutes?: number;
};

export type ProgramMemberState = 'run' | 'late' | 'idle' | 'wait' | 'stop';
export type ProgramMemberRow = {
  id: string;
  name: string;
  state: ProgramMemberState;
  lateMinutes: number;
  minutesDone: number;
  currentMinutes: number;
  currentPct: number;
  startedAt?: string;
  flag?: { at: string; text: string };
  perSession: { sessionId: string; label: 'done' | 'running' | 'stopped' | 'missed' | 'upcoming'; minutes: number }[];
};
export type ProgramWatchItem = {
  severity: 'bad' | 'warn' | 'stop' | 'soon';
  tag: string;
  memberId: string;
  title: string;
  text: string;
};
export type ProgramFollowResult = {
  currentSession?: ProgramFollowSession;
  sessionIndex: number;
  sessionStatus: ('done' | 'current' | 'upcoming')[];
  elapsedPct: number;
  remainingMinutes: number;
  counts: Record<ProgramMemberState, number>;
  kpis: { progressPct: number; done: number; total: number; rhythmPct: number; punctualityPct: number; onTime: number; launched: number; volumePct: number; doneHours: number; plannedHours: number; lateTotal: number; lateAverage: number };
  rows: ProgramMemberRow[];
  watch: ProgramWatchItem[];
  feed: { time: string; text: string; kind: 'open' | 'late' | 'flag' | 'start' }[];
};

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
export const toHHmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function computeProgramFollow(input: ProgramFollowInput): ProgramFollowResult {
  const tol = input.toleranceMinutes ?? 15;
  const now = toMinutes(input.now);
  const sessions = [...input.sessions].sort((a, b) => a.index - b.index);
  const sessionStatus = sessions.map((s) => (s.date < input.today ? 'done' : s.date === input.today ? 'current' : 'upcoming')) as ProgramFollowResult['sessionStatus'];
  const cur = sessions.find((s) => s.date === input.today);
  const planned = (s: ProgramFollowSession) => Math.max(1, toMinutes(s.endTime) - toMinutes(s.startTime));
  const entryOf = (memberId: string, sessionId: string) => input.entries.find((e) => e.memberId === memberId && e.sessionId === sessionId);

  const rows: ProgramMemberRow[] = input.members.map((m) => {
    let state: ProgramMemberState = 'wait';
    let lateMinutes = 0;
    let currentMinutes = 0;
    let startedAt: string | undefined;
    let flag: ProgramMemberRow['flag'];
    let minutesDone = 0;
    const perSession = sessions.map((s, i) => {
      const e = entryOf(m.id, s.id);
      minutesDone += e?.minutes ?? 0;
      let label: 'done' | 'running' | 'stopped' | 'missed' | 'upcoming';
      if (sessionStatus[i] === 'upcoming') label = 'upcoming';
      else if (!e) label = sessionStatus[i] === 'done' ? 'missed' : 'upcoming';
      else label = e.state;
      return { sessionId: s.id, label, minutes: e?.minutes ?? 0 };
    });
    if (cur) {
      const e = entryOf(m.id, cur.id);
      const stopped = input.entries.some((x) => x.memberId === m.id && x.state === 'stopped');
      if (stopped && !e) state = 'stop';
      else if (!e) state = now - toMinutes(cur.startTime) > tol ? 'idle' : 'wait';
      else {
        startedAt = e.startedAt;
        currentMinutes = e.minutes;
        lateMinutes = Math.max(0, toMinutes(e.startedAt) - toMinutes(cur.startTime));
        state = e.state === 'stopped' ? 'stop' : lateMinutes > tol ? 'late' : 'run';
        flag = e.flag;
      }
    }
    const curPlanned = cur ? planned(cur) : 1;
    return { id: m.id, name: m.name, state, lateMinutes, minutesDone, currentMinutes, currentPct: Math.round((currentMinutes / curPlanned) * 100), startedAt, flag, perSession };
  });

  const counts = { run: 0, late: 0, idle: 0, wait: 0, stop: 0 } as Record<ProgramMemberState, number>;
  rows.forEach((r) => { counts[r.state] += 1; });

  const n = Math.max(1, input.members.length);
  const pastSessions = sessions.filter((_, i) => sessionStatus[i] === 'done');
  const doneEntries = input.entries.filter((e) => e.state === 'done');
  const launched = input.entries.length;
  const onTime = input.entries.filter((e) => {
    const s = sessions.find((x) => x.id === e.sessionId);
    return s ? toMinutes(e.startedAt) - toMinutes(s.startTime) <= tol : false;
  }).length;
  const lateTotal = input.entries.reduce((acc, e) => {
    const s = sessions.find((x) => x.id === e.sessionId);
    return acc + (s ? Math.max(0, toMinutes(e.startedAt) - toMinutes(s.startTime)) : 0);
  }, 0);
  const minutes = input.entries.reduce((a, e) => a + e.minutes, 0);
  const elapsedPlanned = pastSessions.reduce((a, s) => a + planned(s), 0) * n + (cur ? Math.min(planned(cur), Math.max(0, now - toMinutes(cur.startTime))) * n : 0);
  const total = n * sessions.length;
  const curElapsed = cur ? Math.min(planned(cur), Math.max(0, now - toMinutes(cur.startTime))) : 0;

  const first = (name: string) => name.split(' ')[0];
  const watch: ProgramWatchItem[] = [];
  rows.forEach((r) => { if (r.state === 'idle') watch.push({ severity: 'bad', tag: 'Action requise', memberId: r.id, title: `${first(r.name)} n’a pas lancé la séance`, text: `Prévue à ${cur?.startTime} · ${now - toMinutes(cur?.startTime ?? '00:00')} min de retard, au-delà de la tolérance de ${tol} min.` }); });
  rows.forEach((r) => { if (r.flag) watch.push({ severity: 'warn', tag: 'Surveillance', memberId: r.id, title: `${first(r.name)} : ${r.flag.text.toLowerCase()} à ${r.flag.at}`, text: `Séance en cours depuis ${r.currentMinutes} min (${r.currentPct} %). À contacter pour faire le point.` }); });
  rows.forEach((r) => { if (r.state === 'stop') watch.push({ severity: 'stop', tag: 'À traiter', memberId: r.id, title: `${first(r.name)} a interrompu le programme`, text: 'Les séances suivantes ne sont pas comptées ; une replanification peut être proposée.' }); });
  rows.forEach((r) => { if (r.state === 'late') watch.push({ severity: 'soon', tag: 'Information', memberId: r.id, title: `${first(r.name)} a démarré avec ${r.lateMinutes} min de retard`, text: `Tolérance de ${tol} min dépassée : la ponctualité du groupe en tient compte.` }); });

  const feed: ProgramFollowResult['feed'] = [];
  if (cur) feed.push({ time: cur.startTime, text: `${cur.title} ouverte pour le groupe`, kind: 'open' });
  rows.forEach((r) => {
    if (cur && r.startedAt) feed.push({ time: r.startedAt, text: `${r.name} a lancé la séance${r.lateMinutes > tol ? ` (retard ${r.lateMinutes} min)` : ''}`, kind: r.lateMinutes > tol ? 'late' : 'start' });
    if (r.flag) feed.push({ time: r.flag.at, text: `${r.name} : ${r.flag.text.toLowerCase()}`, kind: 'flag' });
  });
  feed.sort((a, b) => toMinutes(b.time) - toMinutes(a.time) || (a.kind === 'open' ? 1 : 0) - (b.kind === 'open' ? 1 : 0));

  return {
    currentSession: cur,
    sessionIndex: cur ? sessions.indexOf(cur) : -1,
    sessionStatus,
    elapsedPct: cur ? Math.round((curElapsed / planned(cur)) * 100) : 0,
    remainingMinutes: cur ? Math.max(0, planned(cur) - curElapsed) : 0,
    counts,
    kpis: {
      progressPct: Math.round((doneEntries.length / total) * 100),
      done: doneEntries.length,
      total,
      rhythmPct: pastSessions.length ? Math.round((doneEntries.length / (n * pastSessions.length)) * 100) : 100,
      punctualityPct: launched ? Math.round((onTime / launched) * 100) : 100,
      onTime,
      launched,
      volumePct: elapsedPlanned ? Math.round((minutes / elapsedPlanned) * 100) : 0,
      doneHours: Math.round(minutes / 60),
      plannedHours: Math.round(elapsedPlanned / 60),
      lateTotal,
      lateAverage: launched ? Math.round(lateTotal / launched) : 0,
    },
    rows,
    watch,
    feed,
  };
}
