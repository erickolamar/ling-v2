import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

import { createId } from '@/utils/date';
import { notifyClockChange } from '@/utils/clockEvents';

export type ClockSession = {
  id: string;
  startedAt: number;
  accumulatedMs: number;
  runningSince: number | null;
  finishedAt?: number;
};

export function activeMilliseconds(session: ClockSession, now: number) {
  return session.accumulatedMs + (session.runningSince == null ? 0 : Math.max(0, now - session.runningSince));
}

export function useLingClock(key: string | undefined) {
  const [session, setSession] = useState<ClockSession>();
  const [loadedKey, setLoadedKey] = useState<string>();
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState<string>();
  const current = useRef<ClockSession | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!key) return;
    let subscribed = true;
    current.current = undefined;
    setLoadedKey(undefined);
    setError(undefined);
    setSession(undefined);
    AsyncStorage.getItem(key).then((raw) => {
      if (!subscribed) return;
      const saved: ClockSession | undefined = raw ? JSON.parse(raw) : undefined;
      if (saved && (!saved.id || !Number.isFinite(saved.startedAt) || !Number.isFinite(saved.accumulatedMs))) {
        throw new Error('Session locale invalide.');
      }
      current.current = saved;
      setSession(saved);
      setNow(Date.now());
      setLoadedKey(key);
    }).catch(() => {
      if (subscribed) setError('La session locale est indisponible. Fermez puis rouvrez ce suivi.');
    });
    return () => { subscribed = false; };
  }, [key]);

  const running = session?.runningSince != null && session.finishedAt == null;
  useEffect(() => {
    if (!running) return;
    const ticker = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(ticker);
  }, [running]);

  function write(next?: ClockSession) {
    if (!key || loadedKey !== key) return Promise.resolve();
    current.current = next;
    setSession(next);
    setNow(Date.now());
    const writeNext = queue.current.catch(() => undefined).then(() =>
      next ? AsyncStorage.setItem(key, JSON.stringify(next)) : AsyncStorage.removeItem(key));
    queue.current = writeNext;
    void writeNext.then(notifyClockChange, () => undefined);
    void writeNext.catch(() => setError('La reprise locale est indisponible. Gardez cette fenêtre ouverte pour enregistrer.'));
    return writeNext;
  }

  function toggle() {
    const old = current.current;
    const at = Date.now();
    if (old?.finishedAt != null) return;
    if (!old) {
      void write({ id: createId('clock'), startedAt: at, accumulatedMs: 0, runningSince: at });
    } else if (old.runningSince != null) {
      void write({ ...old, accumulatedMs: activeMilliseconds(old, at), runningSince: null });
    } else {
      void write({ ...old, runningSince: at });
    }
  }

  /** Démarre avec une heure de début passée (« j'ai commencé plus tôt »). */
  function startAt(startedAt: number) {
    if (current.current) return;
    const at = Math.min(startedAt, Date.now());
    void write({ id: createId('clock'), startedAt: at, accumulatedMs: 0, runningSince: at });
  }

  function finish() {
    const old = current.current;
    if (!old) return undefined;
    if (old.finishedAt != null) return old;
    const at = Date.now();
    const ended = { ...old, finishedAt: at, runningSince: null, accumulatedMs: activeMilliseconds(old, at) };
    void write(ended);
    return ended;
  }

  return { session, running, ready: !!key && key === loadedKey, error, toggle, startAt, finish, clear: () => write(),
    seconds: session ? Math.round(activeMilliseconds(session, now) / 1000) : 0 };
}
