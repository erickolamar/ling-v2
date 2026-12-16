import { addDays, todayKey } from '@/utils/date';
import { getLingIcon } from '@/utils/lingIcons';
import { getTrackingTypeLabel, type Task } from '@/utils/types';

export type SmartIntent =
  | 'create'
  | 'execute'
  | 'report'
  | 'organize'
  | 'collaborate'
  | 'consult'
  | 'modify';

export type SmartSuggestion = {
  id: string;
  intent: SmartIntent;
  task?: Task;
  title: string;
  subtitle: string;
  value?: number;
  unit?: string;
  date?: string;
  dateLabel?: string;
  confidence: 'high' | 'medium' | 'low';
  reason?: string;
};

export type SmartParse = {
  raw: string;
  intent: SmartIntent;
  value?: number;
  unit?: string;
  date: string;
  dateLabel: string;
  durationMinutes?: number;
  frequency?: string;
  durationDays?: number;
  draftTitle?: string;
  type?: string;
  stepMinutes?: number;
  targetMinutes?: number;
  suggestions: SmartSuggestion[];
  needsClarification: boolean;
  clarification?: {
    question: string;
    options: { label: string; value: string; task?: Task }[];
  };
};

const UNIT_ALIASES: Record<string, { unit: string; label: string }> = {
  km: { unit: 'km', label: 'km' },
  kilometre: { unit: 'km', label: 'km' },
  kilometres: { unit: 'km', label: 'km' },
  kilomètre: { unit: 'km', label: 'km' },
  kilomètres: { unit: 'km', label: 'km' },
  m: { unit: 'm', label: 'm' },
  metre: { unit: 'm', label: 'm' },
  metres: { unit: 'm', label: 'm' },
  mètre: { unit: 'm', label: 'm' },
  mètres: { unit: 'm', label: 'm' },
  page: { unit: 'pages', label: 'pages' },
  pages: { unit: 'pages', label: 'pages' },
  minute: { unit: 'minutes', label: 'minutes' },
  minutes: { unit: 'minutes', label: 'minutes' },
  min: { unit: 'minutes', label: 'minutes' },
  heure: { unit: 'heures', label: 'heures' },
  heures: { unit: 'heures', label: 'heures' },
  h: { unit: 'heures', label: 'heures' },
  livre: { unit: 'livres', label: 'livres' },
  livres: { unit: 'livres', label: 'livres' },
  verre: { unit: 'verres', label: 'verres' },
  verres: { unit: 'verres', label: 'verres' },
  euro: { unit: '€', label: '€' },
  euros: { unit: '€', label: '€' },
  fcfa: { unit: 'FCFA', label: 'FCFA' },
  franc: { unit: 'FCFA', label: 'FCFA' },
  francs: { unit: 'FCFA', label: 'FCFA' },
  fois: { unit: 'fois', label: 'fois' },
};

const STOP_WORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'pour', 'dans', 'sur', 'avec', 'et',
  'je', 'j', 'ai', 'veux', 'voudrais', 'aimerais', 'chaque', 'par', 'jour', 'semaine',
  'mois', 'pendant', 'hier', 'aujourd', 'hui', 'ce', 'cette', 'matin', 'soir', 'en',
  'a', 'au', 'aux', 'mon', 'ma', 'mes', 'mes', 'mes', 's', 'il', 'elle', 'on', 'nous',
  'vous', 'ils', 'elles', 'est', 'sont', 'fait', 'faire', 'plus', 'moins', 'tres', 'tres',
]);

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractValue(raw: string, normalized: string) {
  const numberMatch = normalized.match(/(\d[\d\s.,]*)/);
  if (!numberMatch) return {};
  const numberText = numberMatch[1].trim().replace(/\s+/g, '').replace(',', '.');
  const value = Number(numberText);
  const after = normalized.slice((numberMatch.index ?? 0) + numberMatch[0].length).trim();
  const unitWord = after.split(' ')[0]?.replace(/[^\p{L}€]/gu, '');
  const unit = unitWord ? UNIT_ALIASES[unitWord] : undefined;
  return { value, unit: unit?.unit, unitLabel: unit?.label };
}

function extractDuration(normalized: string) {
  const match = normalized.match(/(?:en|pendant)\s+(\d+(?:[.,]\d+)?)\s*(minutes?|min|heures?|h)\b/);
  if (!match) return undefined;
  const value = Number(match[1].replace(',', '.'));
  return /h|heure/.test(match[2]) ? Math.round(value * 60) : Math.round(value);
}

function extractDate(normalized: string) {
  const today = todayKey();
  if (/\bavant[- ]hier\b/.test(normalized)) {
    return { date: addDays(today, -2), label: 'avant-hier' };
  }
  if (/\bhier\b/.test(normalized)) {
    return { date: addDays(today, -1), label: 'hier' };
  }
  if (/\bapres demain\b/.test(normalized)) {
    return { date: addDays(today, 2), label: 'après-demain' };
  }
  if (/\bdemain\b/.test(normalized)) {
    return { date: addDays(today, 1), label: 'demain' };
  }
  if (/\baujourd hui\b|\bce matin\b|\bce soir\b/.test(normalized)) {
    return { date: today, label: "aujourd'hui" };
  }
  const weekdays = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  for (let index = 0; index < weekdays.length; index += 1) {
    if (new RegExp(`\\b${weekdays[index]}(?: dernier)?\\b`).test(normalized)) {
      const now = new Date(`${today}T12:00:00`);
      const current = now.getDay();
      let delta = current - index;
      if (delta <= 0) delta += 7;
      return { date: addDays(today, -delta), label: `${weekdays[index]} dernier` };
    }
  }
  return { date: today, label: "aujourd'hui" };
}

function extractFrequency(normalized: string) {
  if (/chaque matin|tous les matins/.test(normalized)) return 'Chaque matin';
  if (/chaque soir|tous les soirs/.test(normalized)) return 'Chaque soir';
  if (/chaque jour|tous les jours|quotidien|par jour/.test(normalized)) return 'Chaque jour';
  if (/chaque semaine|toutes les semaines|hebdomadaire|par semaine/.test(normalized)) return 'Chaque semaine';
  if (/chaque mois|tous les mois|mensuel|par mois/.test(normalized)) return 'Chaque mois';
  return undefined;
}

function extractDurationDays(normalized: string) {
  const match = normalized.match(/pendant\s+(\d+)\s*(jours?|semaines?|mois)/);
  if (!match) return undefined;
  const value = Number(match[1]);
  if (/semaine/.test(match[2])) return value * 7;
  if (/mois/.test(match[2])) return value * 30;
  return value;
}

function detectIntent(normalized: string, hasValue: boolean, hasDate: boolean): SmartIntent {
  const hasPastMarker = /\bj ai\b|\bhier\b|\bavant hier\b|\bdeja\b|\bce matin\b.*\bfait\b|\bce soir\b.*\bfait\b/.test(normalized);
  const hasFrequency = /chaque (jour|matin|soir|semaine|mois)|tous les (jours|matins|soirs|semaines|mois)|par (jour|semaine|mois)|quotidien|hebdomadaire|mensuel/.test(normalized);
  const hasCreationDomain = /jeune|cure|budget|depense|dette|epargne|objectif|liste|projet|suivi|routine|programme|habitude|arret|groupe|medicament|inventaire|prospect/.test(normalized);
  const hasProjectMarker = /\bpendant\s+\d+|\bobjectif\b|\bcommencer\b|\bmettre en place\b|\bje veux\b|\bj aimerais\b|\bje voudrais\b|\bcreer\b/.test(normalized);
  const startsWithAction = /^(marcher|lire|boire|prier|courir|faire|dormir|mediter|etudier|apprendre|travailler|ecrire|ranger|arroser|visiter|appeler|contacter)\b/.test(normalized);

  if (/groupe|membres?|equipe|collectif|supervis/.test(normalized)) return 'collaborate';
  if (/regroupe|regrouper|combine|combinaison|fusionne/.test(normalized)) return 'organize';
  if (/ou en est|ou j en suis|combien|bilan|progression|resultat/.test(normalized)) return 'consult';
  if (/(passe|change|modifie|augmente|reduis|revise).*(objectif|km|pages|minutes|jour)/.test(normalized)) return 'modify';
  if (/\bcreer\b|je veux|j aimerais|je voudrais|commencer|mettre en place/.test(normalized)) return 'create';
  if (!hasPastMarker && (hasFrequency || hasProjectMarker || startsWithAction || hasCreationDomain)) return 'create';
  if (/rapport|ressenti|fatigue|commentaire|difficulte|en \d+ minutes/.test(normalized)) return 'report';
  if (hasValue && (hasDate || hasPastMarker)) return 'execute';
  if (hasValue) return 'execute';
  return 'create';
}

function taskTokens(task: Task) {
  return normalize(`${task.title} ${task.description} ${task.category ?? ''} ${getTrackingTypeLabel(task.trackingType)}`)
    .split(' ')
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function taskUnit(task: Task) {
  return normalize(task.valueConfig.valueUnit ?? '');
}

function scoreTask(task: Task, normalized: string, unit?: string, usage?: Record<string, number>) {
  const queryTokens = normalized
    .split(' ')
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token) && !/^\d/.test(token));
  const tokens = new Set(taskTokens(task));
  let score = 0;
  queryTokens.forEach((token) => {
    if (tokens.has(token)) score += 3;
    else if ([...tokens].some((candidate) => candidate.startsWith(token) || token.startsWith(candidate))) score += 2;
  });
  if (unit && taskUnit(task) && taskUnit(task) === normalize(unit)) score += 4;
  if (getTrackingTypeLabel(task.trackingType).toLowerCase().split(' ').some((word) => normalized.includes(word))) score += 1;
  score += Math.min(3, usage?.[task.id] ?? 0);
  return score;
}

function inferLingType(normalized: string, value?: number, unit?: string, durationMinutes?: number) {
  if (/medicaments?|medicament/.test(normalized) && /matin|midi|soir/.test(normalized)) return 'medication_plan';
  if (/groupe|membres?|equipe|collectif/.test(normalized)) return 'group';
  if (/\bprogramme\b|\bjeune\b|\bcure\b/.test(normalized)) return 'program';
  if (/arret|arreter|sans|sevrage|rechute/.test(normalized)) return 'rechute';
  if (/depense|budget|facture|prix|cout|argent|achat/.test(normalized)) return 'list_calculated';
  if (/cocher|checklist|controle|verifier|appeler\s+\d+\s+personnes/.test(normalized)) return 'pointage';
  if (/pompes?|repetitions?|tractions?|squats?/.test(normalized)) return 'counter';
  if (/par\s+\d+\s*(min|minutes?)|tranches?|paliers?|fractionn/.test(normalized)) return 'chronocompta';
  if (durationMinutes || /minutes?|heures?/.test(normalized)) return 'chronometer';
  if (value !== undefined) return 'valeur_simple';
  return 'valeur_simple';
}

function extractStepMinutes(normalized: string) {
  const match = normalized.match(/(?:par|tranches? de|paliers? de|sessions? de)\s*(\d+(?:[.,]\d+)?)\s*(?:min|minutes?)/);
  return match ? Number(match[1].replace(',', '.')) : undefined;
}

function extractTargetMinutes(normalized: string, value?: number, unit?: string) {
  if (value === undefined) return undefined;
  if (unit === 'heures') return value * 60;
  if (unit === 'minutes') return value;
  const hours = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:h|heures?)\b/);
  return hours ? Number(hours[1].replace(',', '.')) * 60 : undefined;
}

function buildDraftTitle(raw: string, value?: number, unit?: string) {
  const cleaned = raw
    .replace(/^je\s+(veux|voudrais|aimerais)\s+/i, '')
    .replace(/^cr[ée]er\s+(une\s+)?ling\s+(pour\s+)?/i, '')
    .replace(/\b(chaque|tous les|toutes les|pendant|par jour|par semaine|par mois|a partir de|à partir de)\b[\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanedKey = cleaned.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/budget/.test(cleanedKey)) {
    const label = cleaned.replace(/\s+(?:de\s+)?\d[\d\s.,]*(?:fcfa|f cfa|francs?|xof)?\s*$/i, '').replace(/\s+/g, ' ').trim();
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  if (/medicaments?|medicament/.test(cleanedKey)) return 'Médicaments';
  if (!cleaned) return 'Nouvelle Ling';
  if (value !== undefined && unit === 'km') return `Marcher ${value} km`;
  if (value !== undefined && unit === 'pages') return `Lire ${value} pages`;
  if (value !== undefined && unit === 'minutes') return `Marcher ${value} minutes`;
  if (value !== undefined && unit === 'heures') return `Prier ${value} heures`;
  const base = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return base.length > 80 ? `${base.slice(0, 77)}…` : base;
}

export function parseSmartInput(raw: string, tasks: Task[], usage?: Record<string, number>): SmartParse {
  const normalized = normalize(raw);
  const extracted = extractValue(raw, normalized);
  const value = extracted.value;
  let unit = extracted.unit;
  let unitLabel = extracted.unitLabel;
  const durationMinutes = extractDuration(normalized);
  const date = extractDate(normalized);
  const frequency = extractFrequency(normalized);
  const type = inferLingType(normalized, value, unit, durationMinutes);
  let durationDays = extractDurationDays(normalized);
  if (type === 'program' && !durationDays) {
    const span = normalized.match(/(\d+)\s*(jours?|semaines?|mois)\b/);
    if (span) durationDays = Number(span[1]) * (/semaine/.test(span[2]) ? 7 : /mois/.test(span[2]) ? 30 : 1);
  }
  if (!unit && type === 'list_calculated') {
    unit = 'FCFA';
    unitLabel = 'FCFA';
  }
  if (!unit && type === 'pointage') {
    unit = 'points';
    unitLabel = 'points';
  }
  if (!unit && type === 'counter') {
    const counterUnit = normalized.match(/\b(pompes?|tractions?|squats?|repetitions?)\b/);
    if (counterUnit) {
      unit = counterUnit[1];
      unitLabel = counterUnit[1];
    }
  }
  const stepMinutes = extractStepMinutes(normalized);
  const targetMinutes = extractTargetMinutes(normalized, value, unit);
  const intent = detectIntent(normalized, typeof value === 'number', date.label !== "aujourd'hui" || /\bhier\b|aujourd hui|ce matin|ce soir/.test(normalized));

  const ranked = tasks
    .map((task) => ({ task, score: scoreTask(task, normalized, unit, usage) }))
    .sort((left, right) => right.score - left.score);
  const candidates = ranked.filter((item) => item.score > 0).slice(0, 4);
  const top = candidates[0];
  const second = candidates[1];
  const ambiguous = intent !== 'create' && Boolean(top && second && top.score === second.score && top.score > 0);

  const dateLabel = date.label;
  const displayValue = typeof value === 'number' ? `${value}${unit ? ` ${unitLabel ?? unit}` : ''}` : undefined;
  const suggestions: SmartSuggestion[] = [];

  if (intent === 'create') {
    const title = buildDraftTitle(raw, value, unit);
    suggestions.push({
      id: 'create-draft',
      intent,
      title: title ? title.charAt(0).toUpperCase() + title.slice(1) : 'Nouvelle Ling',
      subtitle: [frequency, durationDays ? `${durationDays} jours` : undefined, displayValue].filter(Boolean).join(' · ') || 'Créer une Ling à partir de cette phrase',
      value,
      unit,
      date: date.date,
      dateLabel,
      confidence: 'medium',
      reason: 'Intention de création détectée',
    });
  } else if (intent === 'organize' || intent === 'collaborate') {
    suggestions.push({
      id: 'collective-draft',
      intent,
      title: intent === 'organize' ? 'Préparer une combinaison' : 'Préparer un suivi de groupe',
      subtitle: 'Les Ling, membres et permissions restent à confirmer',
      confidence: 'low',
      reason: 'Opération collective détectée',
    });
  } else if (intent === 'consult' || intent === 'modify') {
    candidates.slice(0, 3).forEach(({ task }, index) => {
      suggestions.push({
        id: `task-${task.id}`,
        intent,
        task,
        title: task.title,
        subtitle: `${getTrackingTypeLabel(task.trackingType)} · ${task.category ?? 'Sans catégorie'}`,
        confidence: index === 0 && !ambiguous ? 'high' : 'medium',
        reason: intent === 'consult' ? 'Ling correspondant à la question' : 'Ling à prévisualiser avant modification',
      });
    });
  } else {
    candidates.slice(0, 3).forEach(({ task }, index) => {
      suggestions.push({
        id: `task-${task.id}`,
        intent,
        task,
        title: task.title,
        subtitle: [
          displayValue,
          dateLabel,
          getTrackingTypeLabel(task.trackingType),
        ].filter(Boolean).join(' · '),
        value,
        unit,
        date: date.date,
        dateLabel,
        confidence: index === 0 && !ambiguous ? 'high' : 'medium',
        reason: index === 0 && !ambiguous ? 'Correspondance la plus probable' : 'Alternative possible',
      });
    });
  }

  let clarification: SmartParse['clarification'];
  if (ambiguous && candidates.length > 1) {
    clarification = {
      question: 'Quelle Ling correspond à votre saisie ?',
      options: candidates.map(({ task }) => ({ label: task.title, value: task.id, task })),
    };
  } else if ((intent === 'execute' || intent === 'report') && !top) {
    clarification = {
      question: 'Quelle Ling voulez-vous utiliser ?',
      options: tasks.slice(0, 5).map((task) => ({ label: task.title, value: task.id, task })),
    };
  } else if (intent === 'create' && !unit && !['list_calculated', 'pointage', 'chronocompta', 'rechute', 'counter', 'medication_plan', 'group'].includes(type)) {
    clarification = {
      question: 'Quelle unité voulez-vous suivre ?',
      options: [
        { label: 'Pages', value: 'pages' },
        { label: 'Minutes', value: 'minutes' },
        { label: 'Livres terminés', value: 'livres' },
      ],
    };
  }

  return {
    raw,
    draftTitle: intent === 'create' ? buildDraftTitle(raw, value, unit) : undefined,
    intent,
    value,
    unit,
    date: date.date,
    dateLabel,
    durationMinutes,
    frequency,
    durationDays,
    type,
    stepMinutes,
    targetMinutes,
    suggestions,
    needsClarification: Boolean(clarification),
    clarification,
  };
}

export function parseMultiSmartInput(raw: string, tasks: Task[], usage?: Record<string, number>): SmartParse[] {
  const segments = raw
    .split(/\s*(?:,|;|\bet\b|\bpuis\b)\s*/i)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 2);
  if (segments.length < 2) return [];
  const parsed = segments
    .map((segment) => parseSmartInput(segment, tasks, usage))
    .filter((item) => typeof item.value === 'number');
  return parsed.length > 1 ? parsed : [];
}

export function smartIntentLabel(intent: SmartIntent) {
  switch (intent) {
    case 'create': return 'Créer';
    case 'execute': return 'Exécuter';
    case 'report': return 'Rapporter';
    case 'organize': return 'Organiser';
    case 'collaborate': return 'Collaborer';
    case 'consult': return 'Consulter';
    case 'modify': return 'Modifier';
    default: return 'Proposition';
  }
}

export function smartTaskIcon(task: Task) {
  return getLingIcon(task);
}
