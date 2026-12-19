import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { activePalette } from '@/utils/activePalette';
import type { CountingColumn } from '@/utils/types';
import { validateCountingStep, type CountingRow, type CountingDraft } from '@/utils/countingEntry';
import { ExecField } from '@/components/ExecWindow';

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

/** Saisie séquentielle du design V2 : un champ, une colonne à la fois ; Entrée ou + passe à la suivante. */
export function CompactCountingInput({ columns, step, draft, onChange, onIssue }: {
  columns: CountingColumn[];
  step: number;
  draft: CountingDraft;
  onChange: (draft: CountingDraft, step: number, completed?: CountingRow) => void;
  onIssue: (title: string, message: string) => void;
}) {
  const column = columns[step];
  if (!column) return null;
  const setValue = (value: string | boolean) => onChange({ ...draft, [column.id]: value }, step);
  const commit = () => {
    const result = validateCountingStep(columns, draft, step);
    if ('issue' in result) { onIssue(result.issue, result.message); return; }
    if ('row' in result) onChange({}, 0, result.row);
    else onChange(draft, result.step);
  };
  const hint = `${column.label} · colonne ${Math.min(step + 1, columns.length)} / ${columns.length}`;
  if (column.type === 'boolean' || column.type === 'select') {
    const options = column.type === 'boolean' ? ['Oui', 'Non'] : column.options ?? [];
    return (
      <ExecField plus onPlus={commit} style={{ flexWrap: 'wrap' }}>
        <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
          <Text style={{ color: activePalette.textMuted, fontSize: 12, fontWeight: '600' }}>{hint}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {options.map((option) => {
              const selected = column.type === 'boolean' ? (option === 'Oui') === Boolean(draft[column.id]) && draft[column.id] !== undefined : draft[column.id] === option;
              return (
                <Pressable key={option} accessibilityRole="button" onPress={() => setValue(column.type === 'boolean' ? option === 'Oui' : option)}
                  style={{ backgroundColor: selected ? activePalette.primary : 'transparent', borderColor: selected ? activePalette.primary : activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ color: selected ? activePalette.primaryText : activePalette.text, fontSize: 12.5, fontWeight: '700' }}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ExecField>
    );
  }
  return (
    <ExecField plus onPlus={commit}>
      <TextInput
        key={column.id}
        autoFocus
        value={String(draft[column.id] ?? '')}
        onChangeText={(value) => setValue(value)}
        accessibilityLabel={column.label}
        onSubmitEditing={commit}
        returnKeyType={step < columns.length - 1 ? 'next' : 'done'}
        submitBehavior="submit"
        keyboardType={column.type === 'number' ? 'numeric' : 'default'}
        placeholder={hint}
        placeholderTextColor={activePalette.textMuted}
        // @ts-expect-error dataSet n'existe que sur react-native-web : règle CSS de la fenêtre compacte
        dataSet={{ lingCompact: '1' }}
        style={{ backgroundColor: 'transparent', borderWidth: 0, color: activePalette.text, flex: 1, fontSize: 16, fontWeight: '600', minHeight: 28, paddingHorizontal: 0, paddingVertical: 0 }}
      />
    </ExecField>
  );
}

/** Collage de plusieurs lignes : une ligne de texte = un enregistrement, colonnes séparées par tabulation, « ; » ou « , ». */
export function parseCountingPaste(text: string, columns: CountingColumn[]): CountingRow[] {
  const rows: CountingRow[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = (line.includes('\t') ? line.split('\t') : line.includes(';') ? line.split(';') : line.split(',')).map((part) => part.trim());
    const row: CountingRow = {};
    columns.forEach((column, index) => {
      const value = parts[index] ?? '';
      row[column.id] = column.type === 'number' ? Number(value.replace(/\s/g, '').replace(',', '.')) || 0 : column.type === 'boolean' ? /^(1|oui|x|vrai|true)$/i.test(value) : value;
    });
    if (columns.some((column) => column.required && !String(row[column.id] ?? '').trim())) continue;
    rows.push(row);
  }
  return rows;
}
