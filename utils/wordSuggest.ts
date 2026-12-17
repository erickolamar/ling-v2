import { readPref, writePref } from '@/utils/syncPrefs';

/**
 * Suggestion de la suite des mots dans les champs de saisie.
 *
 * Trois sources, par ordre de priorité :
 *  1. vos mots appris (plus vous les écrivez, plus ils passent devant) ;
 *  2. les mots déjà écrits dans les autres champs et les lignes de l'écran ;
 *  3. le dictionnaire de départ (vocabulaire de Ling + mots français courants).
 * À égalité, le mot le plus court gagne.
 */

const LEARNED_KEY = 'ling.words.v1';
const NEXT_KEY = 'ling.wordsNext.v1';
const MAX_LEARNED = 600;
const MAX_NEXT = 300;

/** Dictionnaire de départ : vocabulaire de Ling puis mots français courants. */
export const BASE_WORDS: string[] = [
  "bonjour", "bonsoir", "merci", "oui", "non", "aujourd", "demain", "hier", "matin", "midi", "soir", "nuit",
  "avant", "après", "encore", "toujours", "jamais", "souvent", "parfois", "chaque", "tous", "toutes", "beaucoup",
  "peu", "assez", "trop", "bien", "mieux", "mauvais", "bon", "bonne", "petit", "grand", "nouveau", "nouvelle",
  "ancien", "dernier", "premier", "prochain", "fini", "terminé", "commencer", "continuer", "arrêter", "reprendre",
  "essayer", "réussir", "échouer", "avancer", "reculer", "monter", "descendre", "marcher", "courir", "nager",
  "dormir", "manger", "boire", "cuisiner", "lire", "écrire", "étudier", "réviser", "apprendre", "enseigner",
  "prier", "méditer", "chanter", "louer", "jeûner", "travailler", "reposer", "appeler", "envoyer", "recevoir",
  "acheter", "vendre", "payer", "économiser", "dépenser", "compter", "calculer", "mesurer", "vérifier",
  "contrôler", "corriger", "organiser", "ranger", "nettoyer", "laver", "préparer", "planifier", "décider",
  "choisir", "accepter", "refuser", "attendre", "arriver", "partir", "rentrer", "sortir", "visiter", "rencontrer",
  "aider", "soutenir", "remercier", "pardonner", "famille", "enfant", "enfants", "femme", "mari", "ami", "amis",
  "voisin", "collègue", "client", "clients", "patron", "équipe", "groupe", "église", "maison", "bureau", "marché",
  "boutique", "école", "hôpital", "banque", "quartier", "ville", "village", "route", "voiture", "moto", "pied",
  "marche", "sport", "football", "salle", "musculation", "eau", "litre", "verre", "bouteille", "repas", "déjeuner",
  "dîner", "fruit", "légume", "riz", "poisson", "viande", "pain", "café", "thé", "sucre", "sel", "argent",
  "francs", "mille", "cent", "heures", "minutes", "secondes", "semaines", "mois", "année", "kilomètres", "mètres",
  "pages", "chapitres", "livres", "versets", "pourcentage", "objectif", "résultat", "progrès", "effort",
  "discipline", "régularité", "constance", "patience", "courage", "motivation", "prière", "louange", "santé",
  "sommeil", "poids", "forme", "énergie", "fatigue", "stress", "repos", "vacances", "projet", "tâche", "note",
  "commentaire", "rappel", "Ling", "date", "jour", "impossible", "séance", "retard", "Valeur", "Ajouter", "cette",
  "Réessayez", "liste", "rapport", "dans", "cours", "pour", "jours", "début", "ligne", "cible", "Aucune", "Voir",
  "Heure", "semaine", "total", "Ouvrir", "fait", "Sans", "introuvable", "suivi", "rythme", "période", "points",
  "point", "unités", "Enregistrement", "exécution", "programme", "votre", "séances", "saisie", "Enregistrer",
  "journée", "Plus", "Aucun", "réalisée", "Modifier", "moins", "départ", "Durée", "Unité", "combinaison",
  "l’heure", "execution", "avance", "session", "enregistrée", "venir", "bilan", "Supprimer", "temps", "Retirer",
  "réalisé", "être", "Renseignez", "avec", "Paramètres", "colonne", "prévue", "aujourd’hui", "stepper", "lignes",
  "action", "reste", "attendu", "percent", "sont", "Créer", "trim", "Vous", "doit", "Confirmer", "indisponible",
  "atteint", "Ajoutez", "progression", "Écart", "engagement", "compte", "photo", "deux", "palier", "pointage",
  "nombre", "circumference", "Saisissez", "entre", "global", "rapports", "Création", "dates", "prévu",
  "enregistré", "sera", "Options", "Indiquez", "Lancer", "compteur", "pause", "obligatoire", "Chargement",
  "valider", "join", "exécutions", "compléter", "fois", "valeurs", "preuve", "invalide", "comptage", "détaillée",
  "time", "status", "Chronocompta", "requis", "step", "Détail", "Fermer", "draft", "comme", "l’objectif",
  "Déclarer", "initiale", "n’est", "actuelle", "clôture", "Calcul", "seule", "Modification", "actif", "actions",
  "Éléments", "Chronomètre", "delay", "round", "Affichage", "passe", "suivre", "d’exécution", "applicable",
  "Dernière", "Vérifiez", "facultatif", "faire", "Invitation", "attente", "tout", "performance", "next", "kpis",
  "occurrences", "debut", "charger", "Mode", "Changer", "hours", "envoyé", "Prêt", "précédente", "Retour", "Lien",
  "référence", "target", "Activer", "réponse", "coché", "done", "préciser", "rappels", "last", "Duree", "tard",
  "disponible", "Justification", "Titre", "tache", "Masquer", "depart", "Partager", "Repeter", "days", "source",
  "Démarrer", "Prochaine", "déjà", "Montant", "Tâches", "enregistrées", "positive", "simple", "réglages", "cumul",
  "brouillon", "observation", "globale", "kind", "maintenant", "libre", "vers", "cumulé", "Échéance",
  "Suppression", "minute", "Créneau", "Choisissez", "etape", "Aujourd'hui", "défaut", "Lecture", "puis",
  "Terminer", "Appuyez", "vide", "supprimée", "Rien", "Définir", "seconds", "fenêtre", "tolérance", "détaillé",
  "êtes", "Gardez", "result", "progress", "Somme", "liée", "cocher", "commune", "moment", "Fréquence", "J’ai",
  "Réalisées", "Score", "Appréciation", "contrôle", "format", "Médicaments", "count", "horaires", "plan",
  "traiter", "tenu", "parse", "réponses", "Donnez", "definie", "Exécuter", "réalisation", "listes", "intervalle",
  "complet", "reporting", "after", "start", "diff", "depuis", "Envoi", "stat", "replace", "Défi", "zéro", "étapes",
  "Ponctualité", "etre", "peut", "unique", "motif", "rechute", "précise", "activée", "Groupes", "price", "Champ",
  "AAAA-MM-JJ", "Élément", "Réduire", "optionnel", "information", "late", "Aperçu", "première", "e-mail",
  "engagements", "Rechercher", "suivant", "atteinte", "Dictée", "vocale", "today", "Évolution", "précédent",
  "Priorité", "calendrier", "Annuler", "Saisir", "position", "Étape", "question", "prog", "parole", "entry",
  "split", "Choix", "report", "mise", "deja", "existe", "complète", "fixe", "défini", "coches", "email", "réel",
  "pouvez", "calculee", "réalisés", "derniers", "budget", "historique", "success", "continue", "Réinitialiser",
  "direct", "suivante", "manquante", "model", "final", "outils", "Couleur", "l’image", "Maximum", "dépasser",
  "avancées", "Entrée", "finale", "Coller", "désactivé", "description", "Appliquer", "validé", "chiffres",
  "espace", "pointé", "répétitions", "Taux", "Série", "streak", "moyenne", "partial", "attendue", "lancement",
  "membres", "clôturer", "member", "déplacement", "provisoire", "Sous", "horaire", "Chrono", "rule", "Meilleure",
  "planned", "Complément", "Elements", "seulement", "saisies", "Quantité", "réaliser", "ajoutée", "libres",
  "terminés", "pace", "Dernières", "rows", "cochés", "Lancée", "écran", "Enregistrez", "d’abord", "dépassé",
  "Tableau", "bord", "appareil", "ajoutées", "terminées", "l’attendu", "propre", "Activité", "ratio", "valorisés",
  "résultats", "partagée", "commun", "Coche", "autres", "indisponibles", "homogène", "homogeneous", "créée",
  "dossier", "colonnes", "validation", "missing", "ajouté", "d’options", "menu", "Intitulé", "données",
  "d’enregistrer", "responsable", "réelle", "rounded", "l’invitation", "éditions", "warning", "Migrer",
  "placeholder", "suivie", "chronos", "part", "Téléphone", "sélectionnée", "GOAL", "Décrivez", "guidée",
  "paramétrage", "Niveau", "Aller", "loin", "d’occurrences", "Décalage", "automatique", "positif", "confirmé",
  "Inter-séance", "planning", "average", "Terminée", "membre", "group", "limite", "members", "restent", "choisis",
  "toute", "unread", "profil", "hint", "Gérer", "l’activité", "simplement", "skipped", "info", "prefix", "during",
  "déclaré", "renseignés", "Comprendre", "Tracking", "short", "biscuit", "reminders", "valide", "element",
  "emails", "fichier", "etapes", "requise", "renseigner", "l’exécution", "additionner", "journee"];

export type Suggestion = { word: string; add: string; kind: 'mot' | 'suite' };

const learned = new Map<string, number>();
const next = new Map<string, Map<string, number>>();
const context = new Map<string, number>();

export const normWord = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const baseSet = new Map<string, { w: string; rank: number }>(
  BASE_WORDS.map((w, i) => [normWord(w), { w, rank: i }] as const),
);

const WORD_SPLIT = /[^A-Za-zÀ-ÖØ-öø-ÿ'’-]+/;

function restore() {
  try {
    const raw = readPref(LEARNED_KEY);
    if (raw) for (const [w, c] of Object.entries(JSON.parse(raw) as Record<string, number>)) learned.set(w, c);
    const rawNext = readPref(NEXT_KEY);
    if (rawNext) {
      for (const [prev, m] of Object.entries(JSON.parse(rawNext) as Record<string, Record<string, number>>)) {
        next.set(prev, new Map(Object.entries(m)));
      }
    }
  } catch { /* premier démarrage */ }
}
restore();

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const top = [...learned.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_LEARNED);
      writePref(LEARNED_KEY, JSON.stringify(Object.fromEntries(top)));
      const nextTop = [...next.entries()].slice(0, MAX_NEXT)
        .map(([k, m]) => [k, Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4))] as const);
      writePref(NEXT_KEY, JSON.stringify(Object.fromEntries(nextTop)));
    } catch { /* stockage indisponible */ }
  }, 800);
}

function words(text: string): string[] {
  return String(text ?? '').trim().split(WORD_SPLIT).filter((w) => w.length > 2);
}

/** Retient ce que vous venez d'écrire, et l'enchaînement entre les mots. */
export function learnText(text: string) {
  const parts = words(text);
  if (!parts.length) return;
  parts.forEach((w, i) => {
    learned.set(w, (learned.get(w) ?? 0) + 1);
    if (i > 0) {
      const prev = normWord(parts[i - 1]);
      const m = next.get(prev) ?? new Map<string, number>();
      m.set(w, (m.get(w) ?? 0) + 1);
      next.set(prev, m);
    }
  });
  scheduleSave();
}

/** Anticipation : les mots déjà présents ailleurs dans la fenêtre (autres champs, lignes saisies). */
export function setContext(texts: (string | null | undefined)[]) {
  context.clear();
  for (const t of texts) for (const w of words(t ?? '')) context.set(w, (context.get(w) ?? 0) + 1);
}

/** Vrai si le mot fait partie de vos mots appris (affiché avec une étoile). */
export const isLearned = (word: string) => learned.has(word);

/** Nombre de mots connus en ce moment. */
export const dictionarySize = () => BASE_WORDS.length + learned.size;

/** Meilleur mot commençant par ce début, ou null. */
export function bestWord(prefix: string): string | null {
  if (prefix.length < 2) return null;
  const p = normWord(prefix);
  let top: string | null = null;
  let score = 0;
  const test = (w: string, s: number) => {
    if (w.length <= prefix.length || !normWord(w).startsWith(p)) return;
    const total = s - w.length / 50;
    if (total > score) { score = total; top = w; }
  };
  learned.forEach((c, w) => test(w, 100 + c * 100));
  context.forEach((c, w) => test(w, 40 + c * 10));
  baseSet.forEach((v) => test(v.w, 10 - v.rank / 200));
  return top;
}

/** Mot qui suit le plus souvent celui-ci. */
export function nextAfter(prev: string): string | null {
  const m = next.get(normWord(prev));
  if (!m) return null;
  let top: string | null = null;
  let score = 0;
  m.forEach((c, w) => { if (c > score) { score = c; top = w; } });
  return top;
}

export const headOf = (s: string) => s.slice(0, s.lastIndexOf(' ') + 1);
export const wordOf = (s: string) => s.slice(s.lastIndexOf(' ') + 1);
const prevWordOf = (s: string) => {
  const parts = s.trimEnd().split(/\s+/);
  return parts[parts.length - 1] ?? '';
};

/**
 * Suggestion pour la valeur en cours : complète le mot commencé, ou propose le
 * mot suivant juste après un espace. `blocked` contient ce que vous avez refusé.
 */
export function suggestFor(value: string, blocked?: Set<string>): Suggestion | null {
  const current = wordOf(value);
  if (current) {
    if (current.length < 2 || blocked?.has(normWord(current))) return null;
    const m = bestWord(current);
    return m ? { word: m, add: m.slice(current.length), kind: 'mot' } : null;
  }
  if (!value.endsWith(' ')) return null;
  const n = nextAfter(prevWordOf(value));
  return n && !blocked?.has(normWord(n)) ? { word: n, add: n, kind: 'suite' } : null;
}

/** Remet les mots appris à zéro (réglages). */
export function forgetWords() {
  learned.clear();
  next.clear();
  scheduleSave();
}
