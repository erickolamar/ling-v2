import type { ProgramActivityResult } from './programActivities';
import type { ProgramSessionV2 } from './reformV2';

/** Calculs des rapports du Programme (séance, inter-séance, bilan, rapport final). Aucune dépendance d'interface. */
const isDone = (s: ProgramSessionV2) => s.status === 'done' || s.status === 'reported';
const startMs = (s: ProgramSessionV2) => s.date ? new Date(`${s.date}T${s.startTime || '00:00'}:00`).getTime() : Number.POSITIVE_INFINITY;
const sorted = (all: readonly ProgramSessionV2[]) => all.filter((s) => s.status !== 'cancelled').slice().sort((a, b) => startMs(a) - startMs(b) || a.index - b.index);
const pad = (n: number) => String(n).padStart(2, '0');
export const clock = (iso?: string) => { if (!iso) return '—'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : `${pad(d.getHours())}h${pad(d.getMinutes())}`; };
const pct = (value: number, target: number) => target > 0 ? value / target * 100 : null;
const round1 = (n: number) => Math.round(n * 10) / 10;
const minutesBetween = (a?: string, b?: string) => a && b ? Math.max(0, (Date.parse(b) - Date.parse(a)) / 60000) : 0;

export type ReportRow = { label: string; value: string };

export function sessionReport(session: ProgramSessionV2, all: readonly ProgramSessionV2[], activities: readonly ProgramActivityResult[]) {
  const list = sorted(all);
  const total = list.length;
  const position = list.findIndex((s) => s.id === session.id);
  const upTo = list.slice(0, position + 1);
  const cumulDone = upTo.filter((s) => isDone(s) || s.id === session.id && !!session.actualEndAt).length;
  const expected = upTo.length;
  const actualMin = minutesBetween(session.actualStartAt, session.actualEndAt);
  const delay = session.lateMinutes ?? (session.actualStartAt ? Math.max(0, Math.round((Date.parse(session.actualStartAt) - startMs(session)) / 60000)) : 0);
  const during = activities.filter((a) => a.phase === 'during');
  const rows: ReportRow[] = [];
  if (total) rows.push({ label: 'Rythme', value: `${Math.round(pct(cumulDone, expected) ?? 0)} % (${cumulDone}/${expected} attendues)` });
  if (actualMin > 0) rows.push({ label: 'Durée', value: `${Math.round(actualMin)}/${session.durationMinutes} min · ${round1(pct(actualMin, session.durationMinutes) ?? 0).toLocaleString('fr-FR')} %` });
  if (session.actualStartAt) rows.push({ label: 'Heure prévue / réelle', value: `${session.startTime.replace(':', 'h')} / ${clock(session.actualStartAt)}` });
  if (session.actualEndAt) rows.push({ label: 'Fin réelle', value: clock(session.actualEndAt) });
  if (session.actualStartAt) rows.push({ label: 'Retard', value: delay > 0 ? `${delay} minute${delay > 1 ? 's' : ''}` : 'Aucun' });
  for (const item of during) {
    if (item.fusion === 'duration' || item.fusion === 'interval') continue;
    const p = pct(item.value, item.target);
    rows.push({ label: item.title, value: item.target === 1 && !item.unit ? (item.complete ? 'Réalisée' : 'À faire') : `${round1(item.value).toLocaleString('fr-FR')}/${round1(item.target).toLocaleString('fr-FR')}${p == null ? '' : ` · ${Math.round(p)} %`}` });
  }
  const notes: string[] = [];
  if (actualMin > 0) notes.push(actualMin >= session.durationMinutes * 0.95 ? 'La durée prévue est respectée.' : `La séance a duré ${Math.round(actualMin)} min sur ${session.durationMinutes} prévues.`);
  if (delay > (session.toleranceMinutes ?? 15)) notes.push(`Le début a eu ${delay} minutes de retard.`);
  const measured = during.filter((a) => !a.fusion && a.target > 1);
  for (const item of measured) notes.push(`${round1(item.value).toLocaleString('fr-FR')} ${item.title.toLocaleLowerCase('fr')} sur ${round1(item.target).toLocaleString('fr-FR')}.`);
  const next = list[position + 1];
  return {
    added: total ? round1(100 / total) : 0, cumulDone, total, cumulPercent: total ? Math.round(cumulDone / total * 100) : 0,
    rows, appreciation: notes.join(' '), comment: session.observation?.trim() ?? '', next: next ? `inter-séance ${session.index} → ${next.index}` : '',
  };
}

export function interReport(prior: ProgramSessionV2, next: ProgramSessionV2 | undefined, activities: readonly ProgramActivityResult[]) {
  const between = activities.filter((a) => a.phase === 'between');
  const withTarget = between.filter((a) => a.target > 0);
  const performance = withTarget.length ? withTarget.reduce((sum, a) => sum + Math.max(0, Math.min(1, a.value / a.target)), 0) / withTarget.length * 100 : null;
  const rows = between.map((a) => ({ label: a.title, done: a.complete, value: a.target === 1 && !a.unit ? (a.complete ? 'Fait' : 'À faire') : `${round1(a.value).toLocaleString('fr-FR')}/${round1(a.target).toLocaleString('fr-FR')}${a.unit ? ` ${a.unit}` : ''}`,
    perf: pct(a.value, a.target) == null ? '—' : `${round1(Math.min(100, pct(a.value, a.target)!)).toLocaleString('fr-FR')} %` }));
  const remaining = between.filter((a) => !a.complete).map((a) => a.target === 1 && !a.unit ? a.title : `${a.title} (${round1(Math.max(0, a.target - a.value)).toLocaleString('fr-FR')}${a.unit ? ` ${a.unit}` : ''})`);
  const doneTitles = between.filter((a) => a.complete).map((a) => a.title);
  return {
    title: next ? `Inter-séance ${prior.index} → ${next.index}` : `Après la séance ${prior.index}`,
    performance: performance == null ? null : round1(performance), rows,
    done: doneTitles.length ? `Réalisé : ${doneTitles.join(', ')}.` : '',
    remaining: remaining.length ? `Reste à faire : ${remaining.join(' · ')}.` : between.length ? 'Tous les engagements sont tenus.' : '',
    nextAt: next?.date ? `${next.date} ${next.startTime}` : '', nextLabel: next?.title ?? '',
  };
}

export function historyRows(all: readonly ProgramSessionV2[]) {
  const rows = sorted(all).filter((s) => s.actualStartAt && s.actualEndAt).map((s) => ({
    n: s.index, date: s.date, start: clock(s.actualStartAt), end: clock(s.actualEndAt),
    minutes: Math.round(minutesBetween(s.actualStartAt, s.actualEndAt)), delay: s.lateMinutes ?? Math.max(0, Math.round((Date.parse(s.actualStartAt!) - startMs(s)) / 60000)),
  }));
  return { rows, minutes: rows.reduce((a, r) => a + r.minutes, 0), delay: rows.reduce((a, r) => a + r.delay, 0) };
}

export function activityTotals(all: readonly ProgramSessionV2[], resultsFor: (s: ProgramSessionV2) => ProgramActivityResult[]) {
  const map = new Map<string, { title: string; phase: string; unit: string; value: number; target: number }>();
  for (const s of sorted(all)) for (const a of resultsFor(s)) {
    if (a.fusion === 'attendance') continue;
    const key = `${a.phase}|${a.title}`;
    const row = map.get(key) ?? { title: a.title, phase: a.phase, unit: a.unit, value: 0, target: 0 };
    row.value += a.value; row.target += a.target; map.set(key, row);
  }
  return [...map.values()];
}

export function finalReport(all: readonly ProgramSessionV2[], totals: ReturnType<typeof activityTotals>) {
  const list = sorted(all);
  const done = list.filter(isDone);
  const history = historyRows(all);
  const planned = list.reduce((a, s) => a + s.durationMinutes, 0);
  const rows: ReportRow[] = [];
  const hm = (m: number) => `${Math.floor(m / 60)}h${pad(Math.round(m % 60))}`;
  if (history.minutes > 0) rows.push({ label: 'Temps de séance', value: `${hm(history.minutes)} / ${hm(planned)}` });
  const ratios: { label: string; ratio: number }[] = [];
  if (planned > 0 && history.minutes > 0) ratios.push({ label: 'le volume de séance', ratio: history.minutes / planned });
  for (const t of totals) {
    if (t.target <= 0 || t.phase === 'before') continue;
    const ratio = t.value / t.target;
    ratios.push({ label: t.title.toLocaleLowerCase('fr'), ratio });
    rows.push({ label: t.title, value: t.unit === 'min' ? `${hm(t.value)} / ${hm(t.target)}` : `${Math.round(ratio * 1000) / 10} %`.replace('.', ',') });
  }
  const strong = ratios.filter((r) => r.ratio >= 0.95).map((r) => r.label);
  const weak = ratios.filter((r) => r.ratio < 0.8).map((r) => r.label);
  const share = list.length ? done.length / list.length : 0;
  return {
    percent: Math.round(share * 100), done: done.length, total: list.length, rows,
    strong: [share >= 1 ? 'toutes les séances réalisées' : '', ...strong].filter(Boolean),
    weak, first: list[0]?.date ?? '', last: list.at(-1)?.date ?? '',
  };
}
