import {
  createUserWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { StringFormat, getDownloadURL, ref, uploadBytes, uploadString } from 'firebase/storage';

import { requireAuth, requireStorage } from '@/firebaseConfig';

export function subscribeAuthState(
  onData: (user: User | null) => void,
  onError?: (error: Error) => void
) {
  const auth = requireAuth();
  return onAuthStateChanged(auth, onData, onError);
}

export async function registerWithEmail(email: string, password: string) {
  const auth = requireAuth();
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function loginWithEmail(email: string, password: string) {
  const auth = requireAuth();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function sendPasswordResetLink(email: string) {
  const auth = requireAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutCurrentUser() {
  const auth = requireAuth();
  await signOut(auth);
}

export function getCurrentUser() {
  return requireAuth().currentUser;
}

export function requireCurrentUser() {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('Utilisateur non authentifie.');
  }

  return currentUser;
}

export async function updateCurrentUserPhotoURL(photoURL: string) {
  const currentUser = requireCurrentUser();
  await updateProfile(currentUser, { photoURL });
  return photoURL;
}

export async function updateCurrentUserPhotoFromUri(uri: string, mimeType?: string) {
  const currentUser = requireCurrentUser();
  const storage = requireStorage();

  const response = await fetch(uri);
  if (!response.ok && response.status !== 0) {
    throw new Error('Impossible de lire l image selectionnee.');
  }

  const blob = await response.blob();
  const avatarRef = ref(storage, `users/${currentUser.uid}/avatar.jpg`);
  try {
    await uploadBytes(
      avatarRef,
      blob,
      mimeType ? { contentType: mimeType } : undefined
    );
  } finally {
    if (typeof (blob as Blob & { close?: () => void }).close === 'function') {
      (blob as Blob & { close?: () => void }).close?.();
    }
  }

  const downloadURL = await getDownloadURL(avatarRef);
  const nextPhotoURL = `${downloadURL}${downloadURL.includes('?') ? '&' : '?'}v=${Date.now()}`;
  await updateProfile(currentUser, { photoURL: nextPhotoURL });
  return nextPhotoURL;
}

export async function updateCurrentUserPhotoFromDataUrl(dataUrl: string, mimeType?: string) {
  const currentUser = requireCurrentUser();
  const storage = requireStorage();
  const avatarRef = ref(storage, `users/${currentUser.uid}/avatar.jpg`);

  const metadata = mimeType ? { contentType: mimeType } : undefined;
  await uploadString(avatarRef, dataUrl, StringFormat.DATA_URL, metadata);

  const downloadURL = await getDownloadURL(avatarRef);
  const nextPhotoURL = `${downloadURL}${downloadURL.includes('?') ? '&' : '?'}v=${Date.now()}`;
  await updateProfile(currentUser, { photoURL: nextPhotoURL });
  return nextPhotoURL;
}
