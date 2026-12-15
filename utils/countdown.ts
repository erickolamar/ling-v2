/** Compte à rebours d'affichage : la valeur enregistrée reste toujours le temps réellement écoulé. */
export function countdownView(elapsedSeconds: number, totalSeconds: number) {
  const elapsed = Math.max(0, Math.round(elapsedSeconds));
  const total = Math.max(0, Math.round(totalSeconds));
  const left = total - elapsed;
  return left > 0 ? { seconds: left, over: false } : { seconds: Math.abs(left), over: true };
}

export const COUNTDOWN_PRESETS_MIN = [15, 25, 30, 45, 60];

/** Saisie libre en minutes (« 30 », « 1,5 ») → secondes, ou null si invalide. */
export function parseMinutes(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0 || n > 24 * 60) return null;
  return Math.round(n * 60);
}
