import { useEffect, useState } from 'react';
import { readPref, writePref } from '@/utils/syncPrefs';

const KEY = 'ling.effectsReduced.v1';
let reduced = false;
const listeners = new Set<(value: boolean) => void>();

try { reduced = readPref(KEY) === '1'; } catch { /* ignore */ }

/** « Effets réduits » : sans ombres portées ni animations (réglage de l'utilisateur). */
export const effectsReduced = () => reduced;

export function setEffectsReduced(value: boolean) {
  reduced = value;
  listeners.forEach((fn) => fn(value));
  writePref(KEY, value ? '1' : '0');
}

export function useEffectsReduced() {
  const [value, setValue] = useState(reduced);
  useEffect(() => { listeners.add(setValue); setValue(reduced); return () => { listeners.delete(setValue); }; }, []);
  return value;
}
