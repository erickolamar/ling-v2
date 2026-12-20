import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { entryTypeOf, presentationOf, pulseShapeOf, type EntryPresentation, type EntryType, type PulseShape } from '@/utils/programmedEntry';
import type { Task } from '@/utils/types';

export type EntryChoice = { type: EntryType; presentation: EntryPresentation; shape: PulseShape };
export const entryMemoryKey = (taskId: string) => `ling.entry.v1.${taskId}`;

/**
 * Le dernier choix de saisie est mémorisé par Ling sur l'appareil ; sans mémoire, c'est le réglage de la Ling
 * (libre par défaut, rond pour Pulse, cartes pour la saisie programmée).
 */
export function useEntryChoice(task: Pick<Task, 'id' | 'valueConfig'> | null) {
  const [mem, setMem] = useState<Partial<EntryChoice>>({});
  const id = task?.id;
  useEffect(() => {
    let live = true;
    setMem({});
    if (!id) return undefined;
    AsyncStorage.getItem(entryMemoryKey(id)).then((raw) => { if (live && raw) { try { setMem(JSON.parse(raw)); } catch { /* mémoire illisible : on repart du réglage */ } } }).catch(() => undefined);
    return () => { live = false; };
  }, [id]);
  const base: EntryChoice = task
    ? { type: entryTypeOf(task), presentation: presentationOf(task), shape: pulseShapeOf(task) }
    : { type: 'libre', presentation: 'cards', shape: 'round' };
  const choice: EntryChoice = { ...base, ...mem };
  const set = useCallback((patch: Partial<EntryChoice>) => {
    setMem((prev) => {
      const next = { ...prev, ...patch };
      if (id) AsyncStorage.setItem(entryMemoryKey(id), JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, [id]);
  return { choice, set };
}
