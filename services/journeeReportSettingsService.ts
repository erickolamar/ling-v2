import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, StringFormat, uploadString } from 'firebase/storage';
import * as FileSystem from 'expo-file-system/legacy';

import { requireDb, requireStorage } from '@/firebaseConfig';
import { getCurrentUser, requireCurrentUser } from '@/services/authService';
import { logAppError } from '@/utils/logger';

type JourneeReportSettings = {
  ownerId?: string;
  reportBackgroundUrl?: string | null;
  updatedAt?: string;
};

function getJourneeReportSettingsRef(userId: string) {
  return doc(requireDb(), 'users', userId, 'preferences', 'journee');
}

function getJourneeReportBackgroundRef(userId: string) {
  const storage = requireStorage();
  return ref(storage, `users/${userId}/journee/report-background.jpg`);
}

async function saveJourneeReportBackgroundUrl(
  userId: string,
  downloadUrl: string
) {
  const nextBackgroundUrl = `${downloadUrl}${downloadUrl.includes('?') ? '&' : '?'}v=${Date.now()}`;

  await setDoc(
    getJourneeReportSettingsRef(userId),
    {
      ownerId: userId,
      reportBackgroundUrl: nextBackgroundUrl,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  return nextBackgroundUrl;
}

export function subscribeJourneeReportBackgroundUrl(
  onData: (backgroundUrl: string | null) => void,
  onError?: (error: Error) => void
) {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    onData(null);
    return () => {};
  }

  return onSnapshot(
    getJourneeReportSettingsRef(currentUser.uid),
    (snapshot) => {
      const data = snapshot.data() as JourneeReportSettings | undefined;
      onData(data?.reportBackgroundUrl?.trim() || null);
    },
    (error) => {
      logAppError('JourneeReportSettingsService.subscribeJourneeReportBackgroundUrl', error);
      onError?.(error);
    }
  );
}

export async function updateJourneeReportBackgroundFromUri(
  uri: string,
  mimeType?: string
) {
  const currentUser = requireCurrentUser();
  const fileBase64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (!fileBase64) {
    throw new Error("Impossible de lire l'image selectionnee.");
  }

  const dataUrl = `data:${mimeType ?? 'image/jpeg'};base64,${fileBase64}`;
  return updateJourneeReportBackgroundFromDataUrl(dataUrl, mimeType);
}

export async function updateJourneeReportBackgroundFromDataUrl(
  dataUrl: string,
  mimeType?: string
) {
  const currentUser = requireCurrentUser();
  const backgroundRef = getJourneeReportBackgroundRef(currentUser.uid);

  await uploadString(
    backgroundRef,
    dataUrl,
    StringFormat.DATA_URL,
    mimeType ? { contentType: mimeType } : undefined
  );

  const downloadURL = await getDownloadURL(backgroundRef);
  return saveJourneeReportBackgroundUrl(currentUser.uid, downloadURL);
}

export async function clearJourneeReportBackground() {
  const currentUser = requireCurrentUser();
  await setDoc(
    getJourneeReportSettingsRef(currentUser.uid),
    {
      ownerId: currentUser.uid,
      reportBackgroundUrl: null,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}
