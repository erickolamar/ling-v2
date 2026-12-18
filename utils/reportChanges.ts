import { isSent, listDeltas, rankOf, snapTotal, type ExecDelta, type LineSnap } from '@/utils/listDeltas';
import type { Execution, Task } from '@/utils/types';

/**
 * Ce qui a changé entre le dernier rapport ENVOYÉ et maintenant : lignes ajoutées, montants modifiés,
 * lignes supprimées. La comparaison se fait toujours avec le dernier rapport envoyé (celui que le
 * destinataire connaît), jamais avec la séance d'avant. On peut enregistrer plusieurs exécutions
 * sans envoyer : la valeur entre les rapports s'accumule.
 */
export type ChangeItem = { kind: 'added' | 'modified' | 'deleted'; id: string; name: string; amount: number; was?: number };
export type Changes = { items: ChangeItem[]; net: number; added: number; modified: number; deleted: number };
export type Baseline = { at: string; total: number; lines: LineSnap[] };

/** Le dernier rapport envoyé avant `before` (ou le dernier de tous si omis). */
export function lastSentBefore(done: Execution[], before?: Execution): Execution | undefined {
  const limit = before ? rankOf(before) : '\uffff';
  return done.filter((e) => isSent(e) && rankOf(e) < limit).sort((a, b) => rankOf(a).localeCompare(rankOf(b))).pop();
}

/** Ce que contenait ce rapport : l'instantané gardé à l'envoi, sinon l'état de la liste après lui. */
export function baselineOf(sent: Execution, deltas: Map<string, ExecDelta>): Baseline {
  if (sent.reportSnapshot) return sent.reportSnapshot;
  const lines = deltas.get(sent.id)?.after ?? [];
  return { at: sent.date, total: snapTotal(lines), lines };
}

export function computeChanges(current: LineSnap[], baseline?: Baseline): Changes {
  if (!baseline) return { items: [], net: 0, added: 0, modified: 0, deleted: 0 };
  const before = new Map(baseline.lines.map((l) => [l.id, l]));
  const now = new Map(current.map((l) => [l.id, l]));
  const items: ChangeItem[] = [];
  current.forEach((l) => {
    const old = before.get(l.id);
    if (!old) items.push({ kind: 'added', id: l.id, name: l.name, amount: l.total });
    else if (old.total !== l.total || old.name !== l.name) items.push({ kind: 'modified', id: l.id, name: l.name, amount: l.total, was: old.total });
  });
  baseline.lines.forEach((l) => { if (!now.has(l.id)) items.push({ kind: 'deleted', id: l.id, name: l.name, amount: l.total }); });
  return {
    items,
    net: snapTotal(current) - baseline.total,
    added: items.filter((i) => i.kind === 'added').length,
    modified: items.filter((i) => i.kind === 'modified').length,
    deleted: items.filter((i) => i.kind === 'deleted').length,
  };
}

/** La fenêtre de reporting : les exécutions enregistrées depuis le dernier rapport envoyé. */
export function reportingWindow(task: Pick<Task, 'valueConfig'>, done: Execution[]) {
  const sorted = [...done].sort((a, b) => rankOf(a).localeCompare(rankOf(b)));
  const deltas = listDeltas(task, sorted);
  const sent = lastSentBefore(sorted);
  const covered = sorted.filter((e) => !sent || rankOf(e) > rankOf(sent));
  const latest = sorted[sorted.length - 1];
  const current = latest ? deltas.get(latest.id)?.after ?? [] : [];
  const base = sent ? baselineOf(sent, deltas) : undefined;
  return { sorted, deltas, sent, base, covered, latest, current, cumul: snapTotal(current), delta: snapTotal(current) - (base?.total ?? 0) };
}
