import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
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
const config = {
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const stamp = Date.now();
const groupId = `diag-join-${stamp}`;
const token = randomUUID().replace(/-/g, '');
const email = `diag.member.${stamp}@ling-app.test`;
const password = `Diag-${randomUUID()}!`;
const today = new Date().toISOString().slice(0, 10);
const now = new Date().toISOString();
const ownerApp = initializeApp(config, `join-owner-${stamp}`);
const memberApp = initializeApp(config, `join-member-${stamp}`);
const ownerDb = getFirestore(ownerApp);
const memberDb = getFirestore(memberApp);
let member;

try {
  const owner = (await signInWithEmailAndPassword(
    getAuth(ownerApp),
    'demo.ling.3mois@ling-app.test',
    'LingDemo2026!',
  )).user;
  const groupRef = doc(ownerDb, 'groups', groupId);
  const inviteRef = doc(ownerDb, 'groupInvites', token);
  await setDoc(groupRef, {
    ownerId: owner.uid,
    name: `DIAG groupe join ${stamp}`,
    description: 'Diagnostic transaction adhésion',
    mode: 'supervision',
    startDate: today,
    endDate: today,
    memberIds: [owner.uid],
    membersCount: 1,
    createdAt: now,
  });
  await setDoc(doc(ownerDb, 'groups', groupId, 'members', owner.uid), {
    groupId,
    userId: owner.uid,
    email: owner.email,
    displayName: 'Propriétaire diagnostic',
    role: 'supervisor',
    status: 'active',
    joinedAt: now,
  });
  await setDoc(inviteRef, {
    token,
    groupId,
    email: '',
    role: 'member',
    status: 'active',
    createdAt: now,
    presentation: { name: `DIAG groupe join ${stamp}`, mode: 'supervision' },
  });

  member = (await createUserWithEmailAndPassword(getAuth(memberApp), email, password)).user;
  console.log(`MEMBER created: ${member.uid}`);
  const memberRef = doc(memberDb, 'groups', groupId, 'members', member.uid);
  const memberInviteRef = doc(memberDb, 'groupInvites', token);
  const memberGroupRef = doc(memberDb, 'groups', groupId);
  try {
    const result = await runTransaction(memberDb, async (transaction) => {
      const [freshInvite, group, existing] = await Promise.all([
        transaction.get(memberInviteRef),
        transaction.get(memberGroupRef),
        transaction.get(memberRef),
      ]);
      if (!group.exists()) throw new Error('Groupe introuvable.');
      if (group.data().ownerId === member.uid || (existing.exists() && existing.data().status === 'active')) return false;
      if (!freshInvite.exists() || freshInvite.data().groupId !== groupId || freshInvite.data().status !== 'active') throw new Error('Invitation expirée ou révoquée.');
      transaction.set(memberRef, {
        groupId,
        userId: member.uid,
        email: member.email,
        displayName: member.displayName ?? '',
        role: 'member',
        status: 'active',
        invitedAt: now,
        joinedAt: now,
      });
      const ids = Array.from(new Set([...(Array.isArray(group.data().memberIds) ? group.data().memberIds : []), group.data().ownerId, member.uid].filter(Boolean)));
      transaction.update(memberGroupRef, { memberIds: ids, membersCount: ids.length, updatedAt: now });
      transaction.update(memberInviteRef, { status: 'accepted', acceptedBy: member.uid, acceptedAt: now });
      return true;
    });
    console.log(`TRANSACTION result: ${result}`);
    console.log(`MEMBER doc exists: ${(await getDocFromServer(memberRef)).exists()}`);
    console.log(`GROUP membersCount: ${(await getDocFromServer(memberGroupRef)).data().membersCount}`);
  } catch (error) {
    console.log(`TRANSACTION ERROR: code=${error.code ?? ''} message=${error.message}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.log(`DIAG ERROR: code=${error.code ?? ''} message=${error.message}`);
  process.exitCode = 1;
} finally {
  try {
    if (member) {
      const owner = getAuth(ownerApp).currentUser;
      if (owner) {
        const ownerDb2 = getFirestore(ownerApp);
        for (const row of (await getDocsFromServer(collection(ownerDb2, 'groups', groupId, 'members'))).docs) await deleteDoc(row.ref);
        await deleteDoc(doc(ownerDb2, 'groupInvites', token));
        await deleteDoc(doc(ownerDb2, 'groups', groupId));
      }
      await deleteUser(member).catch(() => undefined);
    }
    await signOut(getAuth(ownerApp)).catch(() => undefined);
    console.log('CLEANUP: done');
  } catch (error) {
    console.log(`CLEANUP ERROR: ${error.message}`);
  }
}
