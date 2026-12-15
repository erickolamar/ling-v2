import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';

import { requireStorage } from '@/firebaseConfig';

const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadTaskAppearanceImage(taskId: string, uri: string) {
  if (!taskId) throw new Error('Enregistrez la Ling avant d’ajouter une image.');

  const response = await fetch(uri);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) {
    throw new Error('Le fichier sélectionné n’est pas une image.');
  }
  if (blob.size > MAX_BYTES) {
    throw new Error('L’image dépasse 5 Mo.');
  }

  const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const path = `tasks/${taskId}/appearance/${Date.now()}.${extension}`;
  const storageRef = ref(requireStorage(), path);
  await uploadBytes(storageRef, blob, { contentType: blob.type });
  return getDownloadURL(storageRef);
}


export async function uploadExecutionProofImage(taskId: string, uri: string) {
  if (!taskId) throw new Error('Ling introuvable.');
  const response = await fetch(uri);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) {
    throw new Error('Le fichier sélectionné n’est pas une image.');
  }
  if (blob.size > MAX_BYTES) {
    throw new Error('L’image dépasse 5 Mo.');
  }
  const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const path = `tasks/${taskId}/proofs/${Date.now()}.${extension}`;
  const storageRef = ref(requireStorage(), path);
  await uploadBytes(storageRef, blob, { contentType: blob.type });
  return getDownloadURL(storageRef);
}
