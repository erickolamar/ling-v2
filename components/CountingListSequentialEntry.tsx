import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { CountingDraft, CountingRow } from '@/utils/countingEntry';
import { activePalette as p } from '@/utils/activePalette';
import type { CountingColumn } from '@/utils/types';

import { withAlpha } from '@/components/countingListModel';

const gold = p.primary;
const onGold = p.primaryText;
const goldSoft = withAlpha(gold, 0.1);
const goldLine = withAlpha(gold, 0.45);

type Props = {
  columns: CountingColumn[];
  /**
   * Appelé à la dernière colonne, quand la ligne est complète.
   * L'écran parent se charge de la persister dans l'exécution du jour.
   */
  onComplete: (row: CountingRow) => void;
  /** Incrémenté par « Ajouter un » pour remettre le focus dans la zone de saisie. */
  focusSignal?: number;
};

function isFilled(value: string | boolean | undefined) {
  if (typeof value === 'boolean') return true;
  return String(value ?? '').trim().length > 0;
}

function parseNumberEntry(value: string | boolean | undefined): number | null {
  if (typeof value === 'boolean') return null;
  const cleaned = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}

function columnPlaceholder(column: CountingColumn) {
  const label = column.label.trim();
  return label ? `Saisissez ${label.charAt(0).toLowerCase()}${label.slice(1)}` : 'Saisissez la valeur';
}

/**
 * Zone de saisie séquentielle locale à la Liste comptage.
 * Elle reprend le comportement de SequentialCountingInput en ajoutant les
 * actions de la maquette : bouton ↵, Retour, Ignorer (colonnes optionnelles),
 * erreurs bloquantes pour les champs obligatoires et gestion des types
 * texte / nombre / oui-non / choix.
 */
export function CountingListSequentialEntry({
  columns,
  onComplete,
  focusSignal = 0,
}: Props) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<CountingDraft>({});
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const inputRef = useRef<TextInput>(null);
  // Les handlers lisent ces refs : une validation déclenchée juste après la
  // dernière frappe (ou un double appui sur ↵) voit toujours l'état le plus
  // récent, même avant le re-rendu React.
  const draftRef = useRef<CountingDraft>({});
  const stepRef = useRef(0);
  const columnsSignature = columns
    .map(
      (column) =>
        `${column.id}:${column.type}:${column.required ? '1' : '0'}:${(column.options ?? []).join('|')}`,
    )
    .join(',');

  const goToStep = (next: number) => {
    const safe = Math.max(0, Math.min(next, Math.max(columns.length - 1, 0)));
    stepRef.current = safe;
    setStep(safe);
  };
  const replaceDraft = (next: CountingDraft) => {
    draftRef.current = next;
    setDraft(next);
  };

  // Si la configuration des colonnes change (retour du paramétrage), on
  // repart proprement de la première colonne.
  useEffect(() => {
    stepRef.current = 0;
    setStep(0);
    draftRef.current = {};
    setDraft({});
    setError('');
    setFocusTick((tick) => tick + 1);
  }, [columnsSignature]);

  const safeStep = Math.max(0, Math.min(step, Math.max(columns.length - 1, 0)));
  const column = columns[safeStep];
  const isLast = safeStep >= columns.length - 1;
  const columnId = column?.id;
  const columnType = column?.type;

  // Remet le focus dans le champ courant après chaque passage de colonne,
  // après « Ajouter un » et après une erreur de validation.
  useEffect(() => {
    if (!columnId || columnType === 'boolean' || columnType === 'select') return undefined;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, [columnId, columnType, focusTick, focusSignal]);

  if (!column) return null;

  // Aperçu très discret : la ligne en cours, au fur et à mesure de la saisie.
  const previewText = columns
    .map((item) => {
      const raw = draft[item.id];
      if (typeof raw === 'boolean') return raw ? item.label : '';
      return String(raw ?? '').trim();
    })
    .filter(Boolean)
    .join(' · ');

  const setValue = (value: string | boolean) => {
    const next = { ...draftRef.current, [column.id]: value };
    draftRef.current = next;
    setDraft(next);
    if (error) setError('');
  };

  const fail = (message: string) => {
    setError(message);
    setFocusTick((tick) => tick + 1);
  };

  const finish = (sourceDraft: CountingDraft) => {
    for (let index = 0; index < columns.length; index += 1) {
      const item = columns[index];
      if (item.required && !isFilled(sourceDraft[item.id])) {
        setError(`Champ obligatoire : ${item.label}`);
        goToStep(index);
        setFocusTick((tick) => tick + 1);
        return;
      }
    }
    if (!columns.some((item) => isFilled(sourceDraft[item.id]))) {
      setError('Renseignez au moins une information.');
      setFocusTick((tick) => tick + 1);
      return;
    }
    const row: CountingRow = {};
    for (const item of columns) {
      const raw = sourceDraft[item.id];
      if (!isFilled(raw)) {
        row[item.id] = '';
      } else if (item.type === 'number') {
        row[item.id] = parseNumberEntry(raw) ?? 0;
      } else if (item.type === 'boolean') {
        row[item.id] = raw === true;
      } else {
        row[item.id] = String(raw);
      }
    }
    replaceDraft({});
    goToStep(0);
    setError('');
    setFocusTick((tick) => tick + 1);
    onComplete(row);
  };

  const handleValidate = () => {
    const currentStep = Math.max(0, Math.min(stepRef.current, columns.length - 1));
    const currentColumn = columns[currentStep];
    if (!currentColumn) return;
    const currentDraft = draftRef.current;
    const value = currentDraft[currentColumn.id];
    if (currentColumn.required && !isFilled(value)) {
      fail(`Champ obligatoire : ${currentColumn.label}`);
      return;
    }
    if (
      currentColumn.type === 'number' &&
      isFilled(value) &&
      parseNumberEntry(value) === null
    ) {
      fail(`Valeur numérique attendue : ${currentColumn.label}`);
      return;
    }
    setError('');
    if (currentStep < columns.length - 1) {
      goToStep(currentStep + 1);
      setFocusTick((tick) => tick + 1);
      return;
    }
    finish(currentDraft);
  };

  const handleBack = () => {
    const currentStep = Math.max(0, Math.min(stepRef.current, columns.length - 1));
    if (currentStep <= 0) return;
    setError('');
    goToStep(currentStep - 1);
    setFocusTick((tick) => tick + 1);
  };

  const handleSkip = () => {
    const currentStep = Math.max(0, Math.min(stepRef.current, columns.length - 1));
    const currentColumn = columns[currentStep];
    if (!currentColumn || currentColumn.required) return;
    const nextDraft: CountingDraft = { ...draftRef.current, [currentColumn.id]: '' };
    replaceDraft(nextDraft);
    setError('');
    if (currentStep < columns.length - 1) {
      goToStep(currentStep + 1);
      setFocusTick((tick) => tick + 1);
      return;
    }
    finish(nextDraft);
  };

  const isBoolean = column.type === 'boolean';
  const isSelect = column.type === 'select' && Boolean(column.options?.length);
  const hasActions = safeStep > 0 || !column.required;
  const placeholder = columnPlaceholder(column);

  return (
    <>
      <View style={styles.card}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="clEntryGlow" cx="50%" cy="0%" r="95%">
                <Stop offset="0" stopColor={gold} stopOpacity={0.1} />
                <Stop offset="0.6" stopColor={gold} stopOpacity={0.025} />
                <Stop offset="1" stopColor={gold} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#clEntryGlow)" />
          </Svg>
        </View>

        <View style={styles.header}>
          <Ionicons name="flash" size={14} color={gold} />
          <Text style={styles.eyebrow}>SAISIE SÉQUENTIELLE</Text>
          <View style={styles.pill}>
            <Text style={styles.pillText}>
              Colonne {safeStep + 1}/{columns.length}
            </Text>
          </View>
        </View>

        <View style={styles.fieldLabelRow}>
          <Text style={styles.fieldLabel} numberOfLines={1}>
            {column.label}
          </Text>
          <Text style={styles.fieldKind}>
            {column.required ? 'obligatoire' : 'optionnel'}
          </Text>
        </View>

        {isBoolean ? (
          <View style={styles.choiceRow}>
            <View style={styles.options}>
              {[true, false].map((choice) => {
                const selected = draft[column.id] === choice;
                return (
                  <Pressable
                    key={String(choice)}
                    accessibilityRole="button"
                    accessibilityLabel={`${column.label} : ${choice ? 'Oui' : 'Non'}`}
                    accessibilityState={{ selected }}
                    onPress={() => setValue(choice)}
                    style={({ pressed }) => [
                      styles.option,
                      selected && styles.optionActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.optionText, selected && styles.optionTextActive]}>
                      {choice ? 'Oui' : 'Non'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Valider ce champ"
              onPress={handleValidate}
              style={({ pressed }) => [styles.enterBox, pressed && styles.pressed]}
            >
              <Ionicons name="return-down-back-outline" size={19} color={gold} />
            </Pressable>
          </View>
        ) : isSelect ? (
          <View style={styles.choiceRow}>
            <View style={styles.options}>
              {(column.options ?? []).map((option) => {
                const selected = draft[column.id] === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityLabel={`${column.label} : ${option}`}
                    accessibilityState={{ selected }}
                    onPress={() => setValue(option)}
                    style={({ pressed }) => [
                      styles.option,
                      selected && styles.optionActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.optionText, selected && styles.optionTextActive]}>
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Valider ce champ"
              onPress={handleValidate}
              style={({ pressed }) => [styles.enterBox, pressed && styles.pressed]}
            >
              <Ionicons name="return-down-back-outline" size={19} color={gold} />
            </Pressable>
          </View>
        ) : (
          <View
            style={[
              styles.inputWrap,
              focused && styles.inputWrapFocused,
              error ? styles.inputWrapError : null,
            ]}
          >
            <TextInput
              ref={inputRef}
              key={column.id}
              value={String(draft[column.id] ?? '')}
              onChangeText={setValue}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={handleValidate}
              submitBehavior="submit"
              returnKeyType={isLast ? 'done' : 'next'}
              keyboardType={column.type === 'number' ? 'numeric' : 'default'}
              placeholder={placeholder}
              placeholderTextColor={p.textMuted}
              accessibilityLabel={`${column.label}${column.required ? ' (obligatoire)' : ' (optionnel)'}`}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Valider ce champ"
              onPress={handleValidate}
              style={({ pressed }) => [styles.enterButton, pressed && styles.pressed]}
            >
              <Ionicons name="return-down-back-outline" size={20} color={gold} />
            </Pressable>
          </View>
        )}

        {error ? (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        {hasActions ? (
          <View style={styles.actions}>
            {safeStep > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Revenir à la colonne précédente"
                onPress={handleBack}
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
              >
                <Ionicons name="arrow-back" size={14} color={p.textSecondary} />
                <Text style={styles.actionText}>Retour</Text>
              </Pressable>
            ) : null}
            {!column.required ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ignorer ${column.label} (optionnel)`}
                onPress={handleSkip}
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
              >
                <Text style={styles.actionText}>Ignorer</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.hintRow}>
        <Text style={styles.hintText}>Appuyez sur Entrée</Text>
        <Ionicons name="return-down-back-outline" size={13} color={gold} />
        <Text style={styles.hintText}>
          {isLast ? 'pour ajouter la ligne' : 'pour passer à la colonne suivante'}
        </Text>
      </View>
      {previewText ? (
        <Text accessibilityLabel={`Aperçu de la ligne : ${previewText}`} numberOfLines={1} style={styles.previewText}>
          Aperçu · {previewText}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  previewText: { color: p.textMuted, fontSize: 11, marginBottom: 6, paddingHorizontal: 12 },
  card: {
    backgroundColor: p.surface,
    borderColor: goldLine,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 8,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 9,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  eyebrow: {
    color: gold,
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  pill: {
    backgroundColor: withAlpha(gold, 0.12),
    borderRadius: 8,
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillText: { color: gold, fontSize: 12.5, fontWeight: '700' },
  fieldLabelRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 5,
    paddingHorizontal: 12,
  },
  fieldLabel: { color: p.textSecondary, flexShrink: 1, fontSize: 12.5, fontWeight: '700' },
  fieldKind: { color: p.textMuted, fontSize: 11.5 },
  inputWrap: {
    alignItems: 'center',
    backgroundColor: p.background,
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    marginHorizontal: 12,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 2,
  },
  inputWrapFocused: { borderColor: gold },
  inputWrapError: { borderColor: p.danger },
  input: {
    color: p.text,
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    minHeight: 46,
    paddingVertical: 0,
  },
  enterButton: {
    alignItems: 'center',
    borderRadius: 10,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  choiceRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
  },
  options: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 99,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 42,
    paddingHorizontal: 14,
  },
  optionActive: { backgroundColor: gold, borderColor: gold },
  optionText: { color: p.textSecondary, fontSize: 13, fontWeight: '600' },
  optionTextActive: { color: onGold, fontWeight: '800' },
  enterBox: {
    alignItems: 'center',
    backgroundColor: goldSoft,
    borderColor: goldLine,
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  error: {
    color: p.danger,
    fontSize: 13,
    marginTop: 6,
    paddingHorizontal: 12,
  },
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
    minHeight: 44,
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  actionButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  actionText: { color: p.textSecondary, fontSize: 13.5, fontWeight: '500' },
  hintRow: {
    alignItems: 'center',
    borderLeftColor: gold,
    borderLeftWidth: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 14,
    marginLeft: 4,
    paddingLeft: 10,
  },
  hintText: { color: p.textMuted, fontSize: 13 },
  pressed: { opacity: 0.7 },
});
