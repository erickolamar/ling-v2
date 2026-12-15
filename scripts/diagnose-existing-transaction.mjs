import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, doc, getDocs, getFirestore, query, runTransaction, where } from 'firebase/firestore';
const env = Object.fromEntries(readFileSync(resolve('.env.local'),'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1)]}));
const app=initializeApp({apiKey:env.EXPO_PUBLIC_FIREBASE_API_KEY,authDomain:env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,storageBucket:env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,messagingSenderId:env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,appId:env.EXPO_PUBLIC_FIREBASE_APP_ID},'tx-existing-'+Date.now());
const db=getFirestore(app);const user=(await signInWithEmailAndPassword(getAuth(app),'demo.ling.3mois@ling-app.test','LingDemo2026!')).user;
const snap=await getDocs(query(collection(db,'tasks'),where('ownerId','==',user.uid))); const task=snap.docs[0];console.log('tasks',snap.size,'using',task?.id);
if(task){const ref=doc(db,'tasks',task.id);try{const value=await runTransaction(db,async tx=>{const s=await tx.get(ref);return s.exists()});console.log('EXISTING TRANSACTION READ: OK',value)}catch(e){console.log('EXISTING TRANSACTION READ: ERROR',e.code,e.message)}}
console.log('DONE');
