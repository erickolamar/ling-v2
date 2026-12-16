import { arrayUnion, collection, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { requireDb } from '@/firebaseConfig';
import { getCurrentUser, requireCurrentUser } from '@/services/authService';
import { defaultDayScoreSettings, type DayScore, type DayScoreSettings } from '@/utils/dayScore';

export type DayDecision = { action: 'reporter' | 'annuler' | 'justifier' | 'confirmer'; note: string };
export type DayCloseStats = {planned:number;done:number;fixed:number;onTime:number;reports:number;sent:number;collective:number;collectiveDone:number};
export type DayReportVersion = {
  id: string; at: string; score: DayScore; stats?:DayCloseStats; comment: string; decisions: Record<string, DayDecision>; correction: string;
};
export type DailyReport = {
  comment: string;
  validated: boolean;
  validatedAt?: string;
  step?: number;
  decisions?: Record<string, DayDecision>;
  versions?: DayReportVersion[];
  baseline?: DayCloseStats;
};
const empty: DailyReport = { comment: '', validated: false };
const storage = (uid: string) => collection(requireDb(), 'users', uid, 'dailyReports');
const ref = (uid: string, date: string) => doc(storage(uid), date);

function read(data: Record<string, unknown> | undefined): DailyReport {
  if (!data) return empty;
  return {
    comment: typeof data.comment === 'string' ? data.comment : '',
    validated: data.validated === true,
    validatedAt: typeof data.validatedAt === 'string' ? data.validatedAt : undefined,
    step: typeof data.step === 'number' ? Math.max(0, Math.min(4, data.step)) : 0,
    decisions: data.decisions && typeof data.decisions === 'object' ? data.decisions as Record<string, DayDecision> : {},
    baseline: data.baseline as DayCloseStats|undefined,
    versions: Array.isArray(data.versions) ? data.versions as DayReportVersion[] : [],
  };
}

export function subscribeDailyReport(date: string, onData: (report: DailyReport) => void, onError?: (error: Error) => void) {
  const user = getCurrentUser();
  if (!user) { onData(empty); return () => {}; }
  return onSnapshot(ref(user.uid, date), (snapshot) => onData(read(snapshot.data())), onError);
}

export function subscribeDayReportRange(start: string, end: string, onData: (reports: Record<string, DailyReport>) => void, onError?: (error: Error) => void) {
  const user = getCurrentUser();
  if (!user) { onData({}); return () => {}; }
  const range = query(storage(user.uid), where('date', '>=', start), where('date', '<=', end));
  return onSnapshot(range, (snapshot) => onData(Object.fromEntries(snapshot.docs.map((row) => [row.id, read(row.data())]))), onError);
}

export function subscribeDayScoreSettings(onData: (settings: DayScoreSettings) => void, onError?: (error: Error) => void) {
  const user = getCurrentUser();
  if (!user) { onData(defaultDayScoreSettings); return () => {}; }
  return onSnapshot(ref(user.uid, '_settings'), (snapshot) => {
    const data = snapshot.data()?.settings as DayScoreSettings | undefined;
    onData({ ...defaultDayScoreSettings, ...data });
  }, onError);
}

export async function saveDayScoreSettings(settings: DayScoreSettings) {
  const user = requireCurrentUser();
  await setDoc(ref(user.uid, '_settings'), { ownerId: user.uid, settings, settingsChangedAt: new Date().toISOString() }, { merge: true });
}

export async function saveDayBaseline(date:string,baseline:DayCloseStats) {
  const user=requireCurrentUser();
  await setDoc(ref(user.uid,date),{ownerId:user.uid,date,baseline},{merge:true});
}

export async function saveDayDraft(date: string, draft: { step: number; comment: string; decisions: Record<string, DayDecision>; baseline?:DayCloseStats }) {
  const user = requireCurrentUser();
  await setDoc(ref(user.uid, date), { ownerId: user.uid, date, ...draft, draftAt: new Date().toISOString() }, { merge: true });
}

export async function validateDailyReport(date: string, comment: string,
  detail?: { score: DayScore; decisions: Record<string, DayDecision>; correction: string; stats?:DayCloseStats },
) {
  const user = requireCurrentUser();
  const now = new Date().toISOString();
  const version = detail ? { ...detail, id: now, at: now, comment: comment.trim() } : undefined;
  await setDoc(ref(user.uid, date), {
    ownerId: user.uid, date, comment: comment.trim(),
    validated: detail ? detail.score.closed : true, validatedAt: now,
    ...(version ? { versions: arrayUnion(version), step: 4, decisions: version.decisions } : {}),
  }, { merge: true });
}

/** Niveau Complet : motif d'une journée non clôturée (« Je n'ai pas pu »). Ne valide pas la journée. */
export async function saveClosureExcuse(date: string, note: string) {
  const user = requireCurrentUser();
  await setDoc(ref(user.uid, date), { ownerId: user.uid, date, excuse: note.trim(), excusedAt: new Date().toISOString() }, { merge: true });
}
