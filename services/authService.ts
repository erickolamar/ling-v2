import { Platform } from 'react-native';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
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

export const GOOGLE_LOGIN_AVAILABLE = Platform.OS === 'web';

/** Messages français pour les erreurs de connexion Google (null = annulation silencieuse). */
export function googleLoginErrorMessage(error: unknown): string | null {
  const code = (error as { code?: string } | null)?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée par le navigateur. Autorisez les fenêtres pour ce site puis réessayez.';
    case 'auth/unauthorized-domain':
      return "Ce site n'est pas encore autorisé pour la connexion Google. L'administrateur doit ajouter ce domaine dans Firebase (Authentication > Paramètres > Domaines autorisés).";
    case 'auth/operation-not-allowed':
      return "La connexion Google n'est pas encore activée. L'administrateur doit l'activer dans Firebase (Authentication > Méthode de connexion).";
    case 'auth/account-exists-with-different-credential':
      return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous avec votre mot de passe.';
    case 'auth/network-request-failed':
      return 'Connexion réseau impossible. Vérifiez votre connexion puis réessayez.';
    default:
      return error instanceof Error ? error.message : 'Connexion Google impossible. Veuillez réessayer.';
  }
}

export async function loginWithGoogle() {
  if (!GOOGLE_LOGIN_AVAILABLE) {
    throw new Error('La connexion Google arrive bientôt sur mobile.');
  }
  const auth = requireAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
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
