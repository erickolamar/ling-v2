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
}, `tx2-${Date.now()}`);
const db = getFirestore(app);
const user = (await signInWithEmailAndPassword(getAuth(app), 'demo.ling.3mois@ling-app.test', 'LingDemo2026!')).user;
const id = `diag-tx2-${Date.now()}`;
const ref = doc(db, 'tasks', id);
const today = new Date().toISOString().slice(0, 10);
const now = new Date().toISOString();
try {
  await setDoc(ref, {
    ownerId: user.uid,
    title: `Diagnostic transaction ${id}`,
    startDate: today,
    endDate: today,
    targetValue: 1,
    trackingType: 'valeur_simple',
    valueConfig: { valueUnit: 'unités' },
    reporting: { frequency: 'once', notes: '' },
    status: 'active',
    createdAt: now,
  });
  console.log('task created');
  for (const [label, fn] of [
    ['task transaction read only', () => runTransaction(db, async (tx) => {
      const snapshot = await tx.get(ref);
      return snapshot.exists();
    })],
    ['task transaction read+update', () => runTransaction(db, async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists()) throw new Error('missing');
      tx.update(ref, { title: `Diagnostic transaction ${id} updated` });
      return true;
    })],
  ]) {
    try {
      console.log(`${label}: OK ${await fn()}`);
    } catch (error) {
      console.log(`${label}: ERROR code=${error.code ?? ''} message=${error.message}`);
    }
  }
  console.log('final title', (await getDocFromServer(ref)).data().title);
} catch (error) {
  console.log(`DIAG ERROR code=${error.code ?? ''} message=${error.message}`);
  process.exitCode = 1;
} finally {
  await deleteDoc(ref).catch(() => undefined);
  console.log('CLEANUP: done');
}
