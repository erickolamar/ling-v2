let ready = false;
const listeners = new Set<() => void>();

export function isAppReady() {
  return ready;
}

export function resetAppReady() {
  ready = false;
  listeners.forEach((listener) => listener());
}

export function markAppReady() {
  if (ready) return;
  ready = true;
  listeners.forEach((listener) => listener());
}

export function subscribeAppReady(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
