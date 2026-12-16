import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/**
 * Fenêtre mémorisée (épinglée ou récente). On garde l'adresse et les réglages de la vue (période, onglet, Ling…),
 * jamais une capture : à chaque ouverture la fenêtre se recharge avec les données du moment.
 */
export type WindowRef = {
  key: string;
  title: string;
  subtitle?: string;
  pathname: string;
  params?: Record<string, string>;
  /** Réglages « toujours la période en cours » (sans date), s'ils existent. */
  liveParams?: Record<string, string>;
  /** Épinglée en mode « toujours la période en cours ». */
  follow?: boolean;
  icon?: string;
};

const PINS_KEY = 'ling.pins.v1';
const RECENTS_KEY = 'ling.recents.v1';
const MAX_RECENTS = 4;

let pins: WindowRef[] = [];
let recents: WindowRef[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function windowKey(pathname: string, params?: Record<string, string>) {
  const entries = Object.entries(params ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return pathname + (entries.length ? '?' + entries.map(([k, v]) => `${k}=${v}`).join('&') : '');
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const [a, b] = await Promise.all([AsyncStorage.getItem(PINS_KEY), AsyncStorage.getItem(RECENTS_KEY)]);
    // fusion : une fenêtre enregistrée pendant le chargement ne doit pas être perdue
    if (a) pins = [...pins, ...(JSON.parse(a) as WindowRef[]).filter((x) => !pins.some((y) => y.key === x.key))].slice(0, 12);
    if (b) recents = [...recents, ...(JSON.parse(b) as WindowRef[]).filter((x) => !recents.some((y) => y.key === x.key))].slice(0, MAX_RECENTS);
    save();
    emit();
  } catch { /* stockage indisponible : listes vides */ }
}

const save = () => {
  AsyncStorage.setItem(PINS_KEY, JSON.stringify(pins)).catch(() => undefined);
  AsyncStorage.setItem(RECENTS_KEY, JSON.stringify(recents)).catch(() => undefined);
};

export function pinWindow(ref: WindowRef) {
  pins = [ref, ...pins.filter((item) => item.key !== ref.key)].slice(0, 12);
  save(); emit();
}
export function unpinWindow(key: string) {
  pins = pins.filter((item) => item.key !== key);
  save(); emit();
}
export function recordWindow(ref: WindowRef) {
  if (recents[0]?.key === ref.key && recents[0].subtitle === ref.subtitle) return;
  recents = [ref, ...recents.filter((item) => item.key !== ref.key)].slice(0, MAX_RECENTS);
  save(); emit();
}

function useStore<T>(read: () => T) {
  const [value, setValue] = useState<T>(read);
  useEffect(() => {
    void load();
    const fn = () => setValue(read());
    listeners.add(fn);
    fn();
    return () => { listeners.delete(fn); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}
export const usePinnedWindows = () => useStore(() => pins);
export const useRecentWindows = () => useStore(() => recents);

/** Adresse à rouvrir : la vue mémorisée, ou la période en cours si l'épingle suit le temps. */
export function windowTarget(ref: WindowRef) {
  return { pathname: ref.pathname, params: ref.follow && ref.liveParams ? ref.liveParams : ref.params ?? {} };
}

export function iconForPath(pathname: string) {
  if (/Calendar/i.test(pathname)) return 'calendar-outline';
  if (/Chrono/i.test(pathname)) return 'stopwatch-outline';
  if (/report/i.test(pathname) || /executions/.test(pathname)) return 'document-text-outline';
  if (/mesling/.test(pathname)) return 'list-outline';
  if (/journee/.test(pathname)) return 'today-outline';
  if (/Dashboard|TaskDetail|reporting/i.test(pathname)) return 'stats-chart-outline';
  return 'albums-outline';
}
