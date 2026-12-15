/**
 * Coach de la journée : une seule phrase utile, adaptée à l'état réel, jamais une alerte inutile.
 * Fonction pure : testée dans scripts/test-coach.mjs.
 */
export type CoachInput = {
  total: number;
  done: number;
  running: number;
  late: number;
  upcoming: number;
  hour: number;
  lateTitle?: string;
  runningTitle?: string;
  nextTitle?: string;
  nextTime?: string;
};

export type CoachAction = 'create' | 'openLate' | 'openRunning' | 'openNext' | 'report';
export type CoachAdvice = { tone: 'start' | 'push' | 'focus' | 'next' | 'win' | 'close'; title: string; body: string; actionLabel: string; action: CoachAction };

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

export function coachAdvice(i: CoachInput): CoachAdvice {
  if (i.total === 0) {
    return { tone: 'start', title: 'Commencez par une seule Ling', body: 'Un engagement clair, un objectif chiffré : c’est tout ce qu’il faut pour démarrer. Le reste viendra naturellement.', actionLabel: 'Créer ma première Ling', action: 'create' };
  }
  if (i.done >= i.total) {
    return { tone: 'win', title: 'Journée complète : bravo', body: 'Prenez deux minutes pour envoyer vos rapports. Ce que vous tenez aujourd’hui construit demain.', actionLabel: 'Voir le bilan du jour', action: 'report' };
  }
  if (i.running > 0) {
    return { tone: 'focus', title: `« ${i.runningTitle ?? 'Une Ling'} » est en cours`, body: 'Terminez-la avant d’enchaîner : une Ling finie vaut mieux que trois commencées.', actionLabel: 'Reprendre', action: 'openRunning' };
  }
  if (i.late > 0) {
    if (i.hour >= 20) {
      return { tone: 'close', title: 'Le bilan du soir approche', body: `${i.late} ${plural(i.late, 'engagement reste', 'engagements restent')} à régulariser. Réalisez, justifiez ou reprogrammez : tout est mieux qu’un silence.`, actionLabel: 'Régulariser maintenant', action: 'openLate' };
    }
    return { tone: 'push', title: `${i.late} ${plural(i.late, 'engagement en retard', 'engagements en retard')}`, body: `Reprenez par « ${i.lateTitle ?? 'la première'} ». Un petit pas maintenant remet votre rythme à flot.`, actionLabel: 'Commencer', action: 'openLate' };
  }
  return { tone: 'next', title: 'Vous êtes dans le rythme', body: i.nextTitle ? `Prochain rendez-vous : « ${i.nextTitle} »${i.nextTime ? ` à ${i.nextTime}` : ''}. Gardez ce cap.` : 'Gardez ce cap jusqu’au bilan du soir.', actionLabel: i.nextTitle ? 'Voir la prochaine' : 'Voir le bilan du jour', action: i.nextTitle ? 'openNext' : 'report' };
}
