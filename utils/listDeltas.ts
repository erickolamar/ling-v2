import type { CashierLineItem, Execution, Task } from '@/utils/types';

/**
 * Calcul list : ce que chaque exécution AJOUTE vraiment.
 * Une liste unique se poursuit d'une exécution à l'autre (la fenêtre repart des lignes déjà saisies) :
 * enregistrer la liste entière à chaque fois la recompterait. Une exécution ne compte donc que
 * ses lignes ajoutées, les montants modifiés (la différence) et les lignes supprimées.
 * Une liste multiple (chaque liste repart de zéro) compte simplement ses propres lignes.
 */
export type LineSnap = { id: string; name: string; total: number };
export type ExecDelta = {
  value: number;
  added: CashierLineItem[];
  modified: { item: CashierLineItem; was: number }[];
  removed: CashierLineItem[];
  /** Les lignes de la liste telles qu'elles sont après cette exécution. */
  after: LineSnap[];
};

export const rankOf = (e: Execution) => `${e.date}${e.createdAt ?? ''}`;
export const isRetained = (e: Execution) => !(e.listIncomplete === true || e.listeStatut === 'a_completer');
export const isSent = (e: Execution) => e.reportStatus === 'sent';

export function isSingleList(task: Pick<Task, 'valueConfig'>) {
  const cfg = task.valueConfig;
  return (cfg.listeOrganisation ?? (cfg.listType === 'multiple' ? 'multiple' : 'unique')) === 'unique';
}

const signed = (it: CashierLineItem) => (Number(it.total) || 0) * (it.groupeSign ?? 1);

export function listDeltas(task: Pick<Task, 'valueConfig'>, execs: Execution[]): Map<string, ExecDelta> {
  const single = isSingleList(task);
  const out = new Map<string, ExecDelta>();
  const state = new Map<string, CashierLineItem>();
  const sorted = [...execs].sort((a, b) => rankOf(a).localeCompare(rankOf(b)));
  for (const e of sorted) {
    const items = (e.cashierItems ?? []).filter((l) => !l.parentId);
    const snap = () => [...state.values()].map((l) => ({ id: l.id, name: l.product || '—', total: signed(l) }));
    /* Exécution sans lignes détaillées (valeur seule) ou liste à compléter : rien ne change dans l'état. */
    if (!items.length || !isRetained(e)) {
      out.set(e.id, { value: isRetained(e) ? Number(e.value) || 0 : 0, added: [], modified: [], removed: [], after: snap() });
      continue;
    }
    const added: CashierLineItem[] = [];
    const modified: { item: CashierLineItem; was: number }[] = [];
    const removed: CashierLineItem[] = [];
    const seen = new Set<string>();
    items.forEach((it) => {
      seen.add(it.id);
      const prev = state.get(it.id);
      if (!prev) added.push(it);
      else if (signed(prev) !== signed(it) || (prev.product ?? '') !== (it.product ?? '')) modified.push({ item: it, was: signed(prev) });
      state.set(it.id, it);
    });
    if (single) {
      for (const [id, prev] of [...state.entries()]) {
        if (!seen.has(id)) { removed.push(prev); state.delete(id); }
      }
    }
    const value = added.reduce((n, l) => n + signed(l), 0) + modified.reduce((n, m) => n + signed(m.item) - m.was, 0) - removed.reduce((n, l) => n + signed(l), 0);
    out.set(e.id, { value, added, modified, removed, after: snap() });
  }
  return out;
}

/** La valeur que cette exécution ajoute à la liste. */
export function deltaValue(map: Map<string, ExecDelta>, e: Execution) {
  return map.get(e.id)?.value ?? (Number(e.value) || 0);
}

export const snapTotal = (lines: LineSnap[]) => lines.reduce((n, l) => n + l.total, 0);
