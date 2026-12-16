import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'ling.effectsReduced.v1';
let reduced = false;
const listeners = new Set<(value: boolean) => void>();

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  try { reduced = window.localStorage.getItem(KEY) === '1'; } catch { /* ignore */ }
} else {
  AsyncStorage.getItem(KEY).then((value) => { reduced = value === '1'; listeners.forEach((fn) => fn(reduced)); }).catch(() => {});
}

/** « Effets réduits » : sans ombres portées ni animations (réglage de l'utilisateur). */
export const effectsReduced = () => reduced;

export function setEffectsReduced(value: boolean) {
  reduced = value;
  listeners.forEach((fn) => fn(value));
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try { window.localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* ignore */ }
  } else {
    AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => {});
  }
}

export function useEffectsReduced() {
  const [value, setValue] = useState(reduced);
  useEffect(() => { listeners.add(setValue); setValue(reduced); return () => { listeners.delete(setValue); }; }, []);
  return value;
}
