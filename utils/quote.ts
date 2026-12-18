/**
 * Le devis et son parcours de validation (maquette V4).
 * Un devis ou une liste de besoin part d'une exécution de Calcul list ; le destinataire répond par un lien ;
 * la réponse revient dans les rapports, et la liste validée devient une liste de pointage.
 */
export type QuoteKind = 'devis' | 'besoin';
export type QuoteStatus = 'sent' | 'validated' | 'modified' | 'refused';
export type QuoteLine = { id: string; name: string; quantity: number; unitPrice: number };
export type QuoteResponse = { lines: QuoteLine[]; comment: string; respondedAt: string; decision: 'validate' | 'modify' | 'refuse' };

export type Quote = {
  token: string;
  ownerId: string;
  taskId: string;
  executionId: string;
  kind: QuoteKind;
  number: string;
  title: string;
  currency: string;
  issuedAt: string;
  validityDays: number;
  expiresAt: string;
  vatPercent: number;
  recipientName: string;
  recipientContact: string;
  issuerName: string;
  conditions: string;
  lines: QuoteLine[];
  status: QuoteStatus;
  response?: QuoteResponse;
  converted?: boolean;
};

export const quoteTotal = (lines: QuoteLine[]) => lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0);

/** Un jeton non devinable : le lien ne donne accès qu'à ce devis. */
export function newQuoteToken(number: string) {
  const rnd = () => Math.random().toString(36).slice(2, 6);
  return `${number.replace(/[^0-9a-z]/gi, '').toLowerCase()}-${rnd()}${rnd()}${rnd()}`;
}

export function nextQuoteNumber(existing: string[], year = new Date().getFullYear()) {
  const used = existing.map((n) => (n.startsWith(`${year}-`) ? Number(n.slice(5)) : 0)).filter((n) => Number.isFinite(n));
  return `${year}-${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
}

export type LineChange = { id: string; name: string; state: 'same' | 'qty' | 'removed'; from: number; to: number; before: number; after: number };

/** Ce qui a changé entre la proposition et la réponse : lignes modifiées, retirées, nouveau total. */
export function diffQuote(quote: Pick<Quote, 'lines'>, response?: QuoteResponse): { changes: LineChange[]; before: number; after: number } {
  const after = response?.lines ?? quote.lines;
  const changes = quote.lines.map((l): LineChange => {
    const r = after.find((x) => x.id === l.id);
    if (!r || r.quantity <= 0) return { id: l.id, name: l.name, state: 'removed', from: l.quantity, to: 0, before: l.quantity * l.unitPrice, after: 0 };
    return { id: l.id, name: l.name, state: r.quantity === l.quantity ? 'same' : 'qty', from: l.quantity, to: r.quantity, before: l.quantity * l.unitPrice, after: r.quantity * l.unitPrice };
  });
  return { changes, before: quoteTotal(quote.lines), after: changes.reduce((n, c) => n + c.after, 0) };
}

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = { sent: 'Envoyé', validated: 'Validé', modified: 'Modifié', refused: 'Refusé' };
