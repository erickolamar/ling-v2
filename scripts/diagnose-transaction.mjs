import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  runTransaction,
  setDoc,
  writeBatch,
} from 'firebase/firestore';

const env = Object.fromEntries(
  readFileSync(resolve('.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);
const app = initializeApp({
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
}, `tx-diag-${Date.now()}`);
const db = getFirestore(app);
const id = `diag-tx-${Date.now()}`;
const ref = doc(db, 'users', (await signInWithEmailAndPassword(getAuth(app), 'demo.ling.3mois@ling-app.test', 'LingDemo2026!')).user.uid, 'diagnostics', id);

async function attempt(label, fn) {
  try {
    const result = await fn();
    console.log(`${label}: OK ${result ?? ''}`);
  } catch (error) {
    console.log(`${label}: ERROR code=${error.code ?? ''} message=${error.message}`);
  }
}

await attempt('setDoc initial', async () => setDoc(ref, { stamp: Date.now(), value: 1 }));
await attempt('transaction read+update', async () => runTransaction(db, async (transaction) => {
  const snapshot = await transaction.get(ref);
  if (!snapshot.exists()) throw new Error('missing');
  transaction.update(ref, { value: 2 });
  return 'updated';
}));
await attempt('transaction create', async () => runTransaction(db, async (transaction) => {
  transaction.set(doc(db, 'users', getAuth(app).currentUser.uid, 'diagnostics', `${id}-new`), { value: 1 });
  return 'created';
}));
await attempt('batch write', async () => {
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', getAuth(app).currentUser.uid, 'diagnostics', `${id}-batch`), { value: 1 });
  await batch.commit();
  return 'committed';
});
await attempt('getDocFromServer', async () => (await getDocFromServer(ref)).exists());

for (const suffix of ['', '-new', '-batch']) {
  await deleteDoc(doc(db, 'users', getAuth(app).currentUser.uid, 'diagnostics', `${id}${suffix}`)).catch(() => undefined);
}
console.log('CLEANUP: done');
