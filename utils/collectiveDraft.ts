import type { Task } from '@/utils/types';

export type CollectiveDraft = {
  kind: 'group' | 'combination';
  title: string;
  memberCount?: number;
  targetValue?: number;
  unit?: string;
  frequency?: string;
  durationDays?: number;
  tasks: Task[];
  units: string[];
  homogeneous: boolean;
  warnings: string[];
  impact: string[];
};

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildCollectiveDraft(raw: string, tasks: Task[]): CollectiveDraft {
  const normalized = normalize(raw);
  const kind = /groupe|membres?|equipe|collectif|supervis/.test(normalized) ? 'group' : 'combination';
  const memberMatch = normalized.match(/(\d+)\s*(?:membres?|pers(?:onnes?)?|participants?)/);
  const memberCount = memberMatch ? Number(memberMatch[1]) : undefined;
  const frequencyMatch = normalized.match(/chaque\s+(jour|semaine|mois)|tous les\s+(jours|semaines|mois)|par\s+(jour|semaine|mois)/);
  const frequency = frequencyMatch
    ? `Chaque ${frequencyMatch[1] ?? frequencyMatch[2] ?? frequencyMatch[3]}`
    : undefined;
  const durationMatch = normalized.match(/pendant\s+(\d+|un|une|deux|trois)\s*(jours?|semaines?|mois)/);
  const durationValue = durationMatch
    ? (/^un$/.test(durationMatch[1]) ? 1 : /^une$/.test(durationMatch[1]) ? 1 : /^deux$/.test(durationMatch[1]) ? 2 : /^trois$/.test(durationMatch[1]) ? 3 : Number(durationMatch[1]))
    : undefined;
  const durationDays = durationMatch && durationValue !== undefined
    ? durationValue * (/semaine/.test(durationMatch[2]) ? 7 : /mois/.test(durationMatch[2]) ? 30 : 1)
    : undefined;
  const valueMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(minutes?|min|km|kilometres?|pages?|livres?|fcfa|heures?|h)\b/);
  const targetValue = valueMatch ? Number(valueMatch[1].replace(',', '.')) : undefined;
  const unit = valueMatch
    ? /min/.test(valueMatch[2]) ? 'minutes'
      : /km|kilometre/.test(valueMatch[2]) ? 'km'
        : /page/.test(valueMatch[2]) ? 'pages'
          : /livre/.test(valueMatch[2]) ? 'livres'
            : /fcfa/.test(valueMatch[2]) ? 'FCFA'
              : 'heures'
    : undefined;

  const words = new Set(normalized.split(' ').filter((word) => word.length > 2));
  const matched = tasks
    .map((task) => {
      const titleWords = normalize(task.title).split(' ').filter((word) => word.length > 2);
      const score = titleWords.reduce((sum, word) => sum + (words.has(word) ? 1 : 0), 0);
      return { task, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 6)
    .map((entry) => entry.task);
  const units = Array.from(new Set(matched.map((task) => task.valueConfig.valueUnit?.trim()).filter(Boolean) as string[]));
  const homogeneous = units.length <= 1;

  const warnings: string[] = [];
  if (kind === 'group' && memberCount) warnings.push(`Les ${memberCount} membres doivent encore être identifiés.`);
  if (kind === 'group') warnings.push('Aucune invitation ne sera envoyée automatiquement.');
  if (kind === 'combination' && !homogeneous) {
    warnings.push('Unités incompatibles : aucune addition brute.');
    warnings.push('Une règle de consolidation ou un score composite devra être choisi.');
  }
  if (kind === 'combination' && !matched.length) warnings.push('Aucune Ling source reconnue : la sélection restera à confirmer.');

  const impact: string[] = [];
  if (kind === 'group') {
    impact.push(`${memberCount ?? 'Les'} membre${memberCount && memberCount > 1 ? 's' : ''} à confirmer`);
    impact.push(`${targetValue ?? '—'} ${unit ?? ''} · ${frequency ?? 'fréquence à définir'}`.trim());
    impact.push('Permissions et invitations à valider dans l’écran Groupe');
  } else {
    impact.push(`${matched.length} Ling source${matched.length > 1 ? 's' : ''} détectée${matched.length > 1 ? 's' : ''}`);
    impact.push(homogeneous ? 'Consolidation homogène possible' : 'Progression par objectif, sans somme');
    impact.push('Aucune Ling source ne sera supprimée');
  }

  const purposeMatch = normalized.match(/\bpour\s+(?:la\s+|le\s+|les\s+|l\s+)?(.+)$/);
  const purpose = purposeMatch?.[1]
    ?.replace(/\b(chaque|tous les|toutes les|pendant)\b[\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const groupTitle = purpose
    ? purpose.charAt(0).toUpperCase() + purpose.slice(1)
    : 'Préparer un groupe';

  return {
    kind,
    title: kind === 'group' ? groupTitle : 'Préparer une combinaison',
    memberCount,
    targetValue,
    unit,
    frequency,
    durationDays,
    tasks: matched,
    units,
    homogeneous,
    warnings,
    impact,
  };
}
