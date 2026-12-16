/** Prévient les écrans (chrono flottant) qu'une session de chrono a changé. */
const listeners = new Set<() => void>();
export const onClockChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const notifyClockChange = () => listeners.forEach((fn) => fn());
