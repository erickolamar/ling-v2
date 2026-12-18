import { collection, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';

import { requireDb } from '@/firebaseConfig';
import { requireCurrentUser } from '@/services/authService';
import type { Quote, QuoteResponse, QuoteStatus } from '@/utils/quote';

/**
 * Les devis vivent dans `quotes/{jeton}`. Le jeton est le secret du lien : le destinataire lit et répond
 * à ce seul document, sans compte Ling. (Règles Firestore : voir firebase.rules, bloc `quotes`.)
 */
export async function createQuote(input: Omit<Quote, 'ownerId' | 'status'>): Promise<Quote> {
  const quote: Quote = { ...input, ownerId: requireCurrentUser().uid, status: 'sent' };
  await setDoc(doc(requireDb(), 'quotes', quote.token), JSON.parse(JSON.stringify(quote)));
  return quote;
}

export async function getQuote(token: string): Promise<Quote | undefined> {
  const snap = await getDoc(doc(requireDb(), 'quotes', token));
  return snap.exists() ? (snap.data() as Quote) : undefined;
}

/** Réponse du destinataire (sans connexion). */
export async function respondToQuote(token: string, response: QuoteResponse): Promise<void> {
  const status: QuoteStatus = response.decision === 'validate' ? 'validated' : response.decision === 'modify' ? 'modified' : 'refused';
  await updateDoc(doc(requireDb(), 'quotes', token), JSON.parse(JSON.stringify({ status, response })));
}

export async function markQuoteConverted(token: string): Promise<void> {
  await updateDoc(doc(requireDb(), 'quotes', token), { converted: true });
}

export function subscribeQuotesForTask(taskId: string, onData: (quotes: Quote[]) => void, onError?: (e: Error) => void) {
  const uid = requireCurrentUser().uid;
  return onSnapshot(
    query(collection(requireDb(), 'quotes'), where('ownerId', '==', uid), where('taskId', '==', taskId)),
    (snap) => onData(snap.docs.map((d) => d.data() as Quote).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))),
    (e) => onError?.(e),
  );
}

export function subscribeOwnerQuoteNumbers(onData: (numbers: string[]) => void) {
  const uid = requireCurrentUser().uid;
  return onSnapshot(query(collection(requireDb(), 'quotes'), where('ownerId', '==', uid)), (snap) => onData(snap.docs.map((d) => (d.data() as Quote).number)), () => onData([]));
}
