import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { activePalette } from '@/utils/activePalette';
import type { CountingColumn } from '@/utils/types';
import { validateCountingStep, type CountingRow, type CountingDraft } from '@/utils/countingEntry';

export function SequentialCountingInput({ columns: countingColumns, step: countingStep, draft: countingDraft, onChange, onIssue }: {
  columns: CountingColumn[];
  step: number;
  draft: CountingDraft;
  onChange: (draft: CountingDraft, step: number, completed?: CountingRow) => void;
  onIssue: (title: string, message: string) => void;
}) {
  const column = countingColumns[countingStep];
  if (!column) return null;

  const previewText = countingColumns
    .map((item) => { const raw = countingDraft[item.id]; return typeof raw === 'boolean' ? (raw ? item.label : '') : String(raw ?? '').trim(); })
    .filter(Boolean).join(' · ');
  const setValue = (value: string | boolean) => onChange({ ...countingDraft, [column.id]: value }, countingStep);
  function commitCountingStep() {
    const result = validateCountingStep(countingColumns, countingDraft, countingStep);
    if ('issue' in result) { onIssue(result.issue, result.message); return; }
    if ('row' in result) onChange({}, 0, result.row);
    else onChange(countingDraft, result.step);
  }

  return (
    <View style={styles.countingRowCard}>
      <View style={styles.countingSequentialHeader}>
        <Ionicons name="flash-outline" size={14} color={activePalette.primary} />
        <Text style={styles.countingSequentialTitle}>SAISIE SÉQUENTIELLE</Text>
        <View style={styles.countingStepPill}><Text style={styles.countingStepText}>Colonne {Math.min(countingStep + 1, countingColumns.length)}/{countingColumns.length}</Text></View>
      </View>
      <View style={styles.countingDots}>
        {countingColumns.map((column, index) => (
          <View key={column.id} style={[styles.countingDot, index <= countingStep && styles.countingDotActive]} />
        ))}
      </View>
      {column ? (
        <>
          <Text style={styles.countingFieldLabel}>{column.label}{column.required ? ' *' : ''}</Text>
          {column.type === 'boolean' ? (
            <Pressable
              onPress={() => setValue(!countingDraft[column.id])}
              style={[styles.countingToggle, Boolean(countingDraft[column.id]) && styles.countingToggleActive]}
            >
              <Ionicons name={countingDraft[column.id] ? 'checkbox' : 'square-outline'} size={16} color={countingDraft[column.id] ? activePalette.background : activePalette.textSecondary} />
              <Text style={[styles.countingToggleText, Boolean(countingDraft[column.id]) && styles.countingToggleTextActive]}>{column.label}</Text>
            </Pressable>
          ) : column.type === 'select' ? (
            <View style={styles.countingOptions}>
              {(column.options ?? []).map((option) => {
                const selected = countingDraft[column.id] === option;
                return (
                  <Pressable key={option} onPress={() => setValue(option)} style={[styles.countingOption, selected && styles.countingOptionActive]}>
                    <Text style={[styles.countingOptionText, selected && styles.countingOptionTextActive]}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <TextInput
              key={column.id}
              autoFocus
              value={String(countingDraft[column.id] ?? '')}
              onChangeText={(value) => setValue(value)}
              accessibilityLabel={column.label}
              onSubmitEditing={commitCountingStep}
              returnKeyType={countingStep < countingColumns.length - 1 ? 'next' : 'done'}
              submitBehavior="submit"
              keyboardType={column.type === 'number' ? 'numeric' : 'default'}
              placeholder={column.label}
              placeholderTextColor={activePalette.textMuted}
              style={styles.countingInput}
            />
          )}
          <Text style={styles.countingHint}>
            {countingStep < countingColumns.length - 1
              ? 'Appuyez sur Entrée pour passer à la colonne suivante.'
              : 'Appuyez sur Entrée pour ajouter la ligne.'}
          </Text>
          {previewText ? <Text numberOfLines={1} style={styles.countingHint}>Aperçu · {previewText}</Text> : null}
          <Pressable accessibilityRole="button" onPress={commitCountingStep} style={styles.countingAddButton}>
            <Ionicons name={countingStep < countingColumns.length - 1 ? 'arrow-forward' : 'add'} size={16} color={activePalette.background} />
            <Text style={styles.countingAddText}>{countingStep < countingColumns.length - 1 ? 'Suivant' : 'Ajouter la ligne'}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  countingSequentialHeader: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  countingSequentialTitle: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.7 },
  countingStepPill: { backgroundColor: activePalette.primaryContainer, borderRadius: 99, marginLeft: 'auto', paddingHorizontal: 7, paddingVertical: 4 },
  countingStepText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  countingDots: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  countingDot: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, flex: 1, height: 3 },
  countingDotActive: { backgroundColor: activePalette.primary },
  countingHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 3 },
  countingRowCard: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, gap: 7, padding: 10 },
  countingFieldLabel: { color: activePalette.textMuted, fontSize: 13, fontWeight: '700' },
  countingInput: { backgroundColor: 'rgba(0,0,0,0.14)', borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, color: activePalette.text, fontSize: 20, minHeight: 60, paddingHorizontal: 9, fontWeight: '700', },
  countingOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  countingOption: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 5 },
  countingOptionActive: { backgroundColor: activePalette.primary, borderColor: activePalette.primary },
  countingOptionText: { color: activePalette.textSecondary, fontSize: 12 },
  countingOptionTextActive: { color: activePalette.background, fontWeight: '800' },
  countingToggle: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, flexDirection: 'row', gap: 5, height: 36, paddingHorizontal: 9 },
  countingToggleActive: { backgroundColor: activePalette.primary, borderColor: activePalette.primary },
  countingToggleText: { color: activePalette.textSecondary, fontSize: 12 },
  countingToggleTextActive: { color: activePalette.background, fontWeight: '800' },
  countingAddButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 8, flexDirection: 'row', gap: 5, minHeight: 46, justifyContent: 'center' },
  countingAddText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
});
