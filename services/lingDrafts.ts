import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TaskFormValues } from '@/utils/types';

export type LingDraft = { id: string; step: number; form: TaskFormValues; hasChosenType: boolean };
const prefix = (uid: string) => '@ling_wizard_draft:' + uid + ':';
export const saveLingDraft = (uid: string, draft: LingDraft) =>
  AsyncStorage.setItem(prefix(uid) + draft.id, JSON.stringify(draft));
export const removeLingDraft = (uid: string, id: string) =>
  AsyncStorage.removeItem(prefix(uid) + id);
export async function getLingDrafts(uid: string): Promise<LingDraft[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix(uid)));
  return (await AsyncStorage.multiGet(keys)).flatMap(([, raw]) => {
    try {
      const draft = JSON.parse(raw ?? 'null') as LingDraft | null;
      return draft?.id && draft.form && draft.step >= 1 && draft.step <= 6 ? [draft] : [];
    } catch {
      return [];
    }
  }).reverse();
}
