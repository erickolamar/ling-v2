import { getCashierExecutionTotal } from '@/utils/cashier';
import { remember, remembered } from '@/utils/lingMemory';
import { createId } from '@/utils/date';
import type { CashierLineItem } from '@/utils/types';

/** Occurrence groupée : une liste qui en contient d'autres, chacune comptée en plus (+) ou en moins (−). */
export type Group = { id: string; name: string; sign: 1 | -1 };

export function readGroups(taskId: string): Group[] {
  try {
    const raw = JSON.parse(remembered('groupes', taskId)) as Group[];
    return Array.isArray(raw) ? raw.filter((g) => g && g.id && g.name) : [];
  } catch { return []; }
}
export function writeGroups(taskId: string, groups: Group[]) { remember('groupes', JSON.stringify(groups), taskId); }
export const newGroup = (name: string, sign: 1 | -1 = 1): Group => ({ id: createId('grp'), name: name.trim(), sign });

/** Les lignes d'une sous-liste (les sous-lignes suivent leur mère). */
export const itemsOfGroup = (items: CashierLineItem[], groupId: string) => items.filter((it) => it.groupeId === groupId);

export function groupStats(items: CashierLineItem[], group: Group) {
  const own = itemsOfGroup(items, group.id);
  const total = own.reduce((n, it) => n + getCashierExecutionTotal(it), 0);
  return { count: own.filter((it) => !it.parentId).length, total, signed: total * group.sign };
}

/** Ce que retient l'occurrence : le solde (signé) ou le total (sans signe). */
export function groupedValue(items: CashierLineItem[], retient: 'solde' | 'total') {
  return items.reduce((n, it) => n + getCashierExecutionTotal(it) * (retient === 'solde' ? (it.groupeSign ?? 1) : 1), 0);
}
