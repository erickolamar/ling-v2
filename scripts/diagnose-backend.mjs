import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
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

const config = {
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const stamp = Date.now();
const id = `diag-reprise-${stamp}`;
const today = new Date().toISOString().slice(0, 10);
const now = new Date().toISOString();
const ownerApp = initializeApp(config, `diag-owner-${stamp}`);
const publicApp = initializeApp(config, `diag-public-${stamp}`);
const ownerDb = getFirestore(ownerApp);
const publicDb = getFirestore(publicApp);

try {
  const credential = await signInWithEmailAndPassword(
    getAuth(ownerApp),
    'demo.ling.3mois@ling-app.test',
    'LingDemo2026!',
  );
  const ownerId = credential.user.uid;
  const taskRef = doc(ownerDb, 'tasks', id);
  const groupRef = doc(ownerDb, 'groups', id);
  await setDoc(taskRef, {
    ownerId,
    title: `DIAG privé ${stamp}`,
    description: 'Fixture de diagnostic temporaire',
    startDate: today,
    endDate: today,
    startTime: '00:00',
    targetValue: 1,
    reporting: { frequency: 'once', notes: '' },
    trackingType: 'valeur_simple',
    valueConfig: { valueUnit: 'unités' },
    status: 'active',
    engagementState: 'active',
    createdAt: now,
  });
  await setDoc(groupRef, {
    ownerId,
    name: `DIAG groupe ${stamp}`,
    description: 'Fixture de diagnostic temporaire',
    mode: 'supervision',
    startDate: today,
    endDate: today,
    memberIds: [ownerId],
    membersCount: 1,
    createdAt: now,
  });
  await setDoc(doc(ownerDb, 'groups', id, 'members', ownerId), {
    groupId: id,
    userId: ownerId,
    email: credential.user.email,
    role: 'supervisor',
    status: 'active',
    joinedAt: now,
  });

  console.log(`WRITE owner task/group: OK (${id})`);
  console.log(`OWNER task exists: ${(await getDocFromServer(taskRef)).exists()}`);
  console.log(`OWNER group exists: ${(await getDocFromServer(groupRef)).exists()}`);

  for (const [kind, ref] of [
    ['task', doc(publicDb, 'tasks', id)],
    ['group', doc(publicDb, 'groups', id)],
  ]) {
    try {
      const snapshot = await getDocFromServer(ref);
      console.log(`PUBLIC ${kind} read: ${snapshot.exists() ? 'AUTORISÉ' : 'refusé (absent)'}`);
    } catch (error) {
      console.log(`PUBLIC ${kind} read: refusé (${error.code ?? error.message})`);
    }
  }

  try {
    await getDocFromServer(doc(publicDb, 'users', ownerId));
    console.log('PUBLIC user read: AUTORISÉ');
  } catch (error) {
    console.log(`PUBLIC user read: refusé (${error.code ?? error.message})`);
  }

  await deleteDoc(doc(ownerDb, 'groups', id, 'members', ownerId));
  await deleteDoc(groupRef);
  await deleteDoc(taskRef);
  console.log('CLEANUP: OK');
  await signOut(getAuth(ownerApp));
} catch (error) {
  console.log(`DIAG ERROR: ${error.code ?? ''} ${error.message}`);
  process.exitCode = 1;
}
