import { FocusButton, FocusGrid } from '@/components/FocusLayout';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { saveTask } from '@/services/tasksService';
import {
  addDays,
  dateKeyToDate,
  dateToKey,
  dateToTimeValue,
  formatPickerDate,
  timeValueToDate,
} from '@/utils/date';
import { logAppError } from '@/utils/logger';
import { radii, shadow, spacing } from '@/utils/theme';
import {
  createEmptyTaskForm,
  getTrackingTypeDescription,
  getTrackingTypeLabel,
  type TaskFormValues,
} from '@/utils/types';

import { activePalette } from '@/utils/activePalette';
type PickerMode = 'startDate' | 'endDate' | 'reminderTime' | null;
type ComposerSection = 'task' | 'date' | 'reminder' | 'repeat';
type RepeatUnit = 'jours' | 'semaines' | 'mois' | 'ans';
type RepeatWeekday = 'lun' | 'mar' | 'mer' | 'jeu' | 'ven' | 'sam' | 'dim';
type TrackingTypeOption = {
  value: TaskFormValues['trackingType'];
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
};

const trackingTypeOptions: TrackingTypeOption[] = [
  { value: 'simple', label: 'Début - Fin', icon: 'navigate-outline', accent: activePalette.info},
  { value: 'execution', label: 'Exécution', icon: 'play-circle-outline', accent: activePalette.info},
  { value: 'valeur_simple', label: 'Valeur simple', icon: 'speedometer-outline', accent: activePalette.success},
  { value: 'counter', label: 'Comptage', icon: 'calculator-outline', accent: activePalette.violet},
  { value: 'chronometer', label: 'Chronomètre', icon: 'timer-outline', accent: activePalette.success},
  { value: 'chronocompta', label: 'Chronocompta', icon: 'time-outline', accent: activePalette.warning},
  { value: 'pointage', label: 'Pointage', icon: 'checkmark-circle-outline', accent: activePalette.danger},
  { value: 'list_calculated', label: 'Liste calculée', icon: 'list-outline', accent: activePalette.success},
  { value: 'pointage_calculation', label: 'Pointage calculé', icon: 'grid-outline', accent: activePalette.info},
  { value: 'rechute', label: 'Rechute', icon: 'refresh-circle-outline', accent: activePalette.warning},
];

type CreateTaskBottomSheetProps = {
  visible: boolean;
  initialDate: string;
  onClose: () => void;
  onCreated?: (taskId: string) => void;
};

export function CreateTaskBottomSheet({
  visible,
  initialDate,
  onClose,
  onCreated,
}: CreateTaskBottomSheetProps) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<TaskFormValues>(() => ({
    ...createEmptyTaskForm(),
    startDate: initialDate,
    endDate: initialDate,
  }));
  const [loading, setLoading] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [activeSection, setActiveSection] = useState<ComposerSection>('task');
  const [trackingTypeSheetVisible, setTrackingTypeSheetVisible] = useState(false);
  const [customRepeatVisible, setCustomRepeatVisible] = useState(false);
  const [repeatUnitMenuVisible, setRepeatUnitMenuVisible] = useState(false);
  const [repeatEvery, setRepeatEvery] = useState('1');
  const [repeatUnit, setRepeatUnit] = useState<RepeatUnit>('semaines');
  const [repeatDays, setRepeatDays] = useState<RepeatWeekday[]>(['jeu']);

  useEffect(() => {
    if (!visible) return;
    setForm({
      ...createEmptyTaskForm(),
      startDate: initialDate,
      endDate: initialDate,
      targetValue: '3',
      trackingType: 'list_calculated',
    });
    setPickerMode(null);
    setActiveSection('task');
    setTrackingTypeSheetVisible(false);
    setCustomRepeatVisible(false);
    setRepeatUnitMenuVisible(false);
    setRepeatEvery('1');
    setRepeatUnit('semaines');
    setRepeatDays(['jeu']);
  }, [initialDate, visible]);

  const updateField = <K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const applyDueDate = (nextDate: string) => {
    updateField('startDate', nextDate);
    updateField('endDate', nextDate);
    setActiveSection('task');
  };

  const applyReminder = (nextDate: string, nextTime: string) => {
    updateField('startDate', nextDate);
    updateField('endDate', nextDate);
    updateField('reminders', nextTime);
    setActiveSection('task');
  };

  const handleTrackingTypeSelect = (nextType: TaskFormValues['trackingType']) => {
    updateField('trackingType', nextType);
    setTrackingTypeSheetVisible(false);
    setActiveSection('task');
  };

  const clearDueDate = () => {
    applyDueDate(initialDate);
  };

  const clearRepeat = () => {
    updateField('reportingFrequencyPreset', 'custom');
    updateField('reportingFrequency', 'once');
    updateField('endDate', form.startDate);
  };

  const applyRepeatPreset = (frequency: TaskFormValues['reportingFrequencyPreset']) => {
    updateField('reportingFrequencyPreset', frequency);
    updateField('reportingFrequency', frequency);
    setActiveSection('task');
  };

  const applyOneTimeRepeat = () => {
    updateField('reportingFrequencyPreset', 'custom');
    updateField('reportingFrequency', 'once');
    updateField('endDate', form.startDate);
    setActiveSection('task');
  };

  const applyCustomRepeat = () => {
    const sanitizedEvery = Math.max(1, Number(repeatEvery) || 1);
    const daysValue = repeatDays.length ? repeatDays.join(',') : 'none';
    updateField('reportingFrequencyPreset', 'custom');
    updateField('reportingFrequency', `custom:${sanitizedEvery}:${repeatUnit}:${daysValue}`);
    setCustomRepeatVisible(false);
    setRepeatUnitMenuVisible(false);
    setActiveSection('task');
  };

  const pickerValue = useMemo(() => {
    if (pickerMode === 'startDate') {
      return dateKeyToDate(form.startDate);
    }
    if (pickerMode === 'endDate') {
      return dateKeyToDate(form.endDate);
    }
    return timeValueToDate(form.reminders || '08:00');
  }, [form.endDate, form.reminders, form.startDate, pickerMode]);

  const openPicker = (mode: Exclude<PickerMode, null>) => {
    setPickerMode(mode);
  };

  const handleDateTimeChange = (event: DateTimePickerEvent, selectedValue?: Date) => {
    if (Platform.OS !== 'ios') {
      setPickerMode(null);
    }

    if (event.type === 'dismissed' || !selectedValue || !pickerMode) {
      return;
    }

    if (pickerMode === 'startDate') {
      const nextStartDate = dateToKey(selectedValue);
      updateField('startDate', nextStartDate);
      if (form.reportingFrequency === 'once' || form.endDate < nextStartDate) {
        updateField('endDate', nextStartDate);
      }
      return;
    }

    if (pickerMode === 'endDate') {
      if (form.reportingFrequency === 'once') {
        setActiveSection('task');
        return;
      }
      updateField('endDate', dateToKey(selectedValue));
      setActiveSection('task');
      return;
    }

    const timeValue = dateToTimeValue(selectedValue);
    updateField('reminders', timeValue);
    setActiveSection('task');
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      Alert.alert('Validation', 'Le titre est obligatoire.');
      return;
    }

    if (!form.startDate || !form.endDate) {
      Alert.alert('Validation', 'Les dates de debut et de fin sont obligatoires.');
      return;
    }

    if (form.endDate < form.startDate) {
      Alert.alert('Validation', 'La date de fin doit etre apres la date de debut.');
      return;
    }

    if (form.reportingFrequencyPreset === 'custom' && !form.reportingFrequency.trim()) {
      Alert.alert('Validation', 'Renseignez une frequence personnalisee.');
      return;
    }

    if (form.trackingType === 'chronocompta' && (!Number(form.chronocomptaMinutes) || Number(form.chronocomptaMinutes) <= 0)) {
      Alert.alert('Validation', 'Renseignez un palier Chronocompta superieur a zero.');
      return;
    }

    if ((form.trackingType === 'pointage' || form.trackingType === 'pointage_calculation') && Number(form.pointageTarget) < 0) {
      Alert.alert('Validation', 'La cible de pointage doit etre positive.');
      return;
    }

    if (form.trackingType === 'evolution' && form.evolutionSteps.split(',').map((item) => item.trim()).filter(Boolean).length < 2) {
      Alert.alert('Validation', 'Renseignez au moins deux etapes pour la valeur evolution.');
      return;
    }

    try {
      setLoading(true);
      const savedTask = await saveTask(form);
      onCreated?.(savedTask.id);
      onClose();
    } catch (serviceError) {
      const message = serviceError instanceof Error ? serviceError.message : 'Impossible d enregistrer la tache pour le moment.';
      logAppError('CreateTaskBottomSheet.handleSave', serviceError);
      Alert.alert('Erreur', message);
    } finally {
      setLoading(false);
    }
  };

  const dueDateLabel = getDueDateLabel(form.endDate, initialDate);
  const repeatLabel = getRepeatLabel(form.reportingFrequencyPreset, form.reportingFrequency);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.handle} />
          <View style={styles.composerHeader}>
            <View style={styles.titleField}>
              <Ionicons
                name="pencil-outline"
                size={17}
                color={activePalette.success}style={styles.titleIcon}
              />
              <TextInput
              effect="trait"
                placeholder="Ajoutez un titre à votre tâche..."
                value={form.title}
                onChangeText={(value) => updateField('title', value)}
                placeholderTextColor={activePalette.textMuted}style={styles.titleInput}
              />
              <View style={styles.titleDivider} />
              <Pressable
                onPress={() => {
                  // Bouton visuel pour coller à la maquette.
                }}
                style={styles.voiceButton}
              >
                <Ionicons name="mic-outline" size={18} color={activePalette.text}/>
              </Pressable>
            </View>
          </View>

          <View style={styles.summaryRow}>
            {dueDateLabel ? (
              <SummaryChip
                icon="calendar-outline"
                title={`Échéance : ${dueDateLabel}`}
                tone="green"
                onPress={() => setActiveSection('date')}
                onRemove={clearDueDate}
              />
            ) : null}
            {repeatLabel ? (
              <SummaryChip
                icon="repeat-outline"
                title={repeatLabel}
                tone="blue"
                onPress={() => setActiveSection('repeat')}
                onRemove={clearRepeat}
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveSection('reminder')}
              style={styles.reminderButton}
            >
              <Ionicons
                name="notifications-outline"
                size={17}
                color={activePalette.text}/>
            </Pressable>
          </View>

          <ScrollView
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={styles.content}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.descriptionCard}>
              <Text style={styles.descriptionLabel}>Description</Text>
              <TextInput
              effect="trait"
                multiline
                placeholder="Donnez un contexte à votre tâche..."
                placeholderTextColor={activePalette.textMuted}value={form.description}
                onChangeText={(value) => updateField('description', value)}
                style={styles.descriptionInput}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.toolsRow}>
              <View style={styles.tasksCard}>
                <Ionicons name="home-outline" size={18} color={activePalette.text}/>
                <Text style={styles.tasksCardLabel}>Tâches</Text>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => setTrackingTypeSheetVisible(true)}
                style={({ pressed }) => [
                  styles.followCard,
                  pressed && styles.cardPressed,
                ]}
              >
                <Text style={styles.toolKicker}>Valeur à suivre</Text>
                <Text style={styles.followValue}>
                  {getTrackingDisplayLabel(form.trackingType)}
                </Text>
              </Pressable>

              <View style={styles.weightCard}>
                <Text style={styles.toolKicker}>Poids performance</Text>
                <FocusGrid columns={3} items={[1, 2, 3, 4, 5]} itemKey={String} label="Poids de performance"
                  renderItem={(weight) => <FocusButton label={String(weight)} primary={Number(form.targetValue) === weight}
                    onPress={() => updateField('targetValue', String(weight))} />}
                />
              </View>

              <View style={styles.attachButton}>
                <Ionicons name="attach-outline" size={20} color={activePalette.textSecondary}/>
              </View>
            </View>
          </ScrollView>

          <View style={styles.submitFooter}>
            <Pressable
              onPress={handleSave}
              disabled={loading}
              style={[
                styles.primaryButton,
                loading && styles.primaryButtonDisabled,
              ]}
            >
              <AliveCheck size={19} color={activePalette.text} />
              <Text style={styles.primaryButtonText}>
                {loading ? 'Enregistrement...' : 'Ajouter la tâche'}
              </Text>
            </Pressable>
          </View>

          <Modal
            visible={trackingTypeSheetVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setTrackingTypeSheetVisible(false)}
          >
            <View style={styles.trackingOverlay}>
              <Pressable
                style={styles.trackingBackdrop}
                onPress={() => setTrackingTypeSheetVisible(false)}
              />
              <View
                style={[
                  styles.trackingSheet,
                  { paddingBottom: Math.max(insets.bottom, spacing.md) },
                ]}
              >
                <View style={styles.trackingHandle} />
                <View style={styles.trackingHeader}>
                  <View style={styles.trackingHeaderIcon}>
                    <Ionicons name="speedometer-outline" size={20} color={activePalette.info}/>
                  </View>
                  <View style={styles.trackingHeaderText}>
                    <Text style={styles.trackingTitle}>Type de valeur à suivre</Text>
                    <Text style={styles.trackingSubtitle}>
                      Choisissez le type de suivi qui correspond à votre besoin.
                    </Text>
                    <Text style={styles.trackingSelectionText}>
                      Sélection actuelle : {getTrackingPreviewLabel(form.trackingType)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setTrackingTypeSheetVisible(false)}
                    hitSlop={10}
                    style={styles.trackingClose}
                  >
                    <Ionicons name="close" size={20} color={activePalette.textSecondary}/>
                  </Pressable>
                </View>

                <View style={styles.trackingGrid}>
                  {trackingTypeOptions.map((option) => {
                    const selected = form.trackingType === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        accessibilityRole="button"
                        onPress={() => handleTrackingTypeSelect(option.value)}
                        style={[
                          styles.trackingOption,
                          selected && styles.trackingOptionSelected,
                        ]}
                      >
                        <View
                          style={[
                            styles.trackingIconWrap,
                            { backgroundColor: `${option.accent}1A` },
                            selected && { borderColor: option.accent },
                          ]}
                        >
                          <Ionicons name={option.icon} size={24} color={option.accent} />
                        </View>
                        <Text
                          style={[
                            styles.trackingOptionLabel,
                            selected && styles.trackingOptionLabelSelected,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.trackingInfoCard}>
                  <Ionicons name="information-circle-outline" size={18} color={activePalette.info}/>
                  <View style={styles.trackingInfoTextBlock}>
                    <Text style={styles.trackingInfoText}>
                      {getTrackingTypeDescription(form.trackingType)}
                    </Text>
                    <Text style={styles.trackingInfoSubtext}>
                      Les réglages détaillés restent dans les paramètres du ling.
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </Modal>

          {activeSection === 'date' ? (
            <View style={styles.floatingMenu}>
              <View style={styles.dateMenu}>
                <DateShortcut
                  label={`Aujourd'hui (${formatWeekday(initialDate)})`}
                  onPress={() => applyDueDate(initialDate)}
                />
                <DateShortcut
                  label={`Demain (${formatWeekday(dateToKey(new Date(dateKeyToDate(initialDate).getTime() + 24 * 60 * 60 * 1000)))})`}
                  onPress={() => applyDueDate(dateToKey(new Date(dateKeyToDate(initialDate).getTime() + 24 * 60 * 60 * 1000)))}
                />
                <DateShortcut
                  label={`Semaine prochaine (${formatWeekday(dateToKey(new Date(dateKeyToDate(initialDate).getTime() + 7 * 24 * 60 * 60 * 1000)))})`}
                  onPress={() => applyDueDate(dateToKey(new Date(dateKeyToDate(initialDate).getTime() + 7 * 24 * 60 * 60 * 1000)))}
                />
                <DateShortcut
                  label="Choisir une date"
                  onPress={() => openPicker('endDate')}
                />
              </View>
            </View>
          ) : null}

          {activeSection === 'reminder' ? (
            <View style={styles.floatingMenu}>
              <View style={styles.dateMenu}>
                <DateShortcut
                  icon="reload-circle-outline"
                  label="Plus tard dans la journee (19:00)"
                  onPress={() => applyReminder(initialDate, '19:00')}
                />
                <DateShortcut
                  icon="time-outline"
                  label={`Demain (${formatWeekday(addDays(initialDate, 1))}, 09:00)`}
                  onPress={() => applyReminder(addDays(initialDate, 1), '09:00')}
                />
                <DateShortcut
                  icon="add-circle-outline"
                  label={`Semaine prochaine (${formatWeekday(addDays(initialDate, 7))}, 09:00)`}
                  onPress={() => applyReminder(addDays(initialDate, 7), '09:00')}
                />
                <DateShortcut
                  icon="calendar-clear-outline"
                  label="Choisir une date et une heure"
                  onPress={() => openPicker('reminderTime')}
                />
              </View>
            </View>
          ) : null}

          {activeSection === 'repeat' ? (
            <View style={styles.floatingMenu}>
              <View style={styles.dateMenu}>
                <RepeatShortcut
                  label="Ponctuelle"
                  active={form.reportingFrequency === 'once'}
                  onPress={applyOneTimeRepeat}
                />
                <RepeatShortcut
                  label="Tous les jours"
                  active={form.reportingFrequencyPreset === 'daily'}
                  onPress={() => applyRepeatPreset('daily')}
                />
                <RepeatShortcut
                  label="Jours de semaine"
                  active={form.reportingFrequency === 'weekdays'}
                  onPress={() => {
                    updateField('reportingFrequencyPreset', 'custom');
                    updateField('reportingFrequency', 'weekdays');
                    setActiveSection('task');
                  }}
                />
                <RepeatShortcut
                  label="Toutes les semaines"
                  active={form.reportingFrequencyPreset === 'weekly'}
                  onPress={() => applyRepeatPreset('weekly')}
                />
                <RepeatShortcut
                  label="Tous les mois"
                  active={form.reportingFrequencyPreset === 'monthly'}
                  onPress={() => applyRepeatPreset('monthly')}
                />
                <RepeatShortcut
                  label="Tous les ans"
                  active={form.reportingFrequency === 'yearly'}
                  onPress={() => {
                    updateField('reportingFrequencyPreset', 'custom');
                    updateField('reportingFrequency', 'yearly');
                    setActiveSection('task');
                  }}
                />
                <RepeatShortcut
                  label="Personnalise"
                  active={form.reportingFrequencyPreset === 'custom' && !['weekdays', 'yearly'].includes(form.reportingFrequency)}
                  onPress={() => {
                    setCustomRepeatVisible(true);
                  }}
                />
              </View>
            </View>
          ) : null}

        </View>

        {pickerMode && Platform.OS !== 'web' ? (
          <DateTimePicker
            mode={pickerMode === 'reminderTime' ? 'time' : 'date'}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            value={pickerValue}
            onChange={handleDateTimeChange}
          />
        ) : null}

        {customRepeatVisible ? (
          <View style={styles.centeredOverlay}>
            <Pressable style={styles.centeredBackdrop} onPress={() => setCustomRepeatVisible(false)} />
            <View style={styles.repeatCard}>
              <Text style={styles.repeatCardTitle}>Répétition chaque...</Text>

              <View style={styles.repeatRow}>
                <TextInput
              effect="trait"
                  value={repeatEvery}
                  onChangeText={setRepeatEvery}
                  keyboardType="numeric"
                  style={styles.repeatCountInput}
                />
                <Pressable onPress={() => setRepeatUnitMenuVisible((current) => !current)} style={styles.repeatUnitButton}>
                  <Text style={styles.repeatUnitButtonText}>{repeatUnit}</Text>
                  <Ionicons name="chevron-down" size={14} color={activePalette.textSecondary}/>
                </Pressable>
              </View>

              {repeatUnitMenuVisible ? (
                <View style={styles.repeatUnitMenu}>
                  {(['jours', 'semaines', 'mois', 'ans'] as RepeatUnit[]).map((unit) => (
                    <Pressable
                      key={unit}
                      onPress={() => {
                        setRepeatUnit(unit);
                        setRepeatUnitMenuVisible(false);
                      }}
                      style={styles.repeatUnitOption}>
                      <Text style={styles.repeatUnitOptionText}>{unit}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <View style={styles.repeatDaysGrid}>
                {(['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as RepeatWeekday[]).map((day) => {
                  const selected = repeatDays.includes(day);
                  return (
                    <Pressable
                      key={day}
                      onPress={() =>
                        setRepeatDays((current) =>
                          selected ? current.filter((item) => item !== day) : [...current, day]
                        )
                      }
                      style={[styles.repeatDayChip, selected && styles.repeatDayChipSelected]}>
                      <Text style={[styles.repeatDayChipText, selected && styles.repeatDayChipTextSelected]}>
                        {day.toUpperCase()}.
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.repeatActions}>
                <Pressable onPress={() => setCustomRepeatVisible(false)} style={styles.repeatTextButton}>
                  <Text style={styles.repeatTextButtonLabel}>ANNULER</Text>
                </Pressable>
                <Pressable onPress={applyCustomRepeat} style={styles.repeatTextButton}>
                  <Text style={styles.repeatTextButtonLabel}>OK</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function DateShortcut({
  label,
  icon = 'calendar-outline',
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.dateShortcut}>
      <Ionicons name={icon} size={16} color={activePalette.textSecondary}/>
      <Text style={styles.dateShortcutLabel}>{label}</Text>
    </Pressable>
  );
}

function SummaryChip({
  icon,
  title,
  subtitle,
  tone = 'neutral',
  onPress,
  onRemove,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  tone?: 'neutral' | 'green' | 'blue';
  onPress?: () => void;
  onRemove: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.summaryChip,
        tone === 'green' && styles.summaryChipGreen,
        tone === 'blue' && styles.summaryChipBlue,
      ]}
    >
      <Ionicons
        name={icon}
        size={15}
        color={tone === 'green' ? '#A7E53D' : tone === 'blue' ? '#8DB0FF' : '#D3DBE6'}
      />
      <View style={styles.summaryTextBlock}>
        <Text
          style={[
            styles.summaryChipTitle,
            tone === 'green' && styles.summaryChipTitleGreen,
            tone === 'blue' && styles.summaryChipTitleBlue,
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[
              styles.summaryChipSubtitle,
              tone === 'green' && styles.summaryChipSubtitleGreen,
              tone === 'blue' && styles.summaryChipSubtitleBlue,
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Pressable onPress={onRemove} hitSlop={8} style={styles.summaryChipRemove}>
        <Ionicons
          name="close-circle"
          size={16}
          color={tone === 'green' ? '#6F8A2A' : tone === 'blue' ? '#5B72B3' : '#25303C'}
        />
      </Pressable>
    </Pressable>
  );
}

function RepeatShortcut({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.dateShortcut}>
      <Ionicons name="apps-outline" size={16} color={active ? '#FFFFFF' : '#E7ECF5'} />
      <Text style={[styles.dateShortcutLabel, active && styles.repeatShortcutLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function formatWeekday(dateKey: string) {
  return dateKeyToDate(dateKey)
    .toLocaleDateString('fr-FR', { weekday: 'long' })
    .replace(/^./, (character) => character.toLowerCase());
}

function getDueDateLabel(dateKey: string, todayKey: string) {
  if (!dateKey) return null;
  if (dateKey === todayKey) return "Aujourd'hui";
  if (dateKey === addDays(todayKey, 1)) return 'Demain';
  return formatPickerDate(dateKey);
}

function getRepeatLabel(
  preset: TaskFormValues['reportingFrequencyPreset'],
  value: string
) {
  if (value === 'once') return 'Ponctuelle';
  if (preset === 'daily' && value === 'daily') return 'Tous les jours';
  if (value === 'weekdays') return 'Jours de semaine';
  if (preset === 'weekly' && value === 'weekly') return 'Toutes les semaines';
  if (preset === 'monthly' && value === 'monthly') return 'Tous les mois';
  if (value === 'yearly') return 'Tous les ans';
  if (value.startsWith('custom:')) {
    const [, every = '1', unit = 'semaines'] = value.split(':');
    return `Tous les ${every} ${unit}`;
  }
  if (preset === 'custom' && value && value !== 'custom') return `Repeter : ${value}`;
  if (preset === 'custom') return 'Personnalise';
  return null;
}

function getTrackingDisplayLabel(type: TaskFormValues['trackingType']) {
  const option = trackingTypeOptions.find((item) => item.value === type);
  return option?.label ?? getTrackingTypeLabel(type);
}

function getTrackingPreviewLabel(type: string) {
  if (type === 'list_calculated') return 'Liste calculée';
  if (type === 'pointage_calculation') return 'Pointage calcul';
  if (type === 'evolution') return 'Evolution';
  if (type === 'execution') return 'Tâche simple';
  return getTrackingTypeLabel(type);
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgba(4, 7, 11, 0.72)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: { flex: 1 },
  sheet: {
    backgroundColor: activePalette.background,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '92%',
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 4,
    marginBottom: 12,
    width: 44,
  },
  composerHeader: {
    marginBottom: 10,
  },
  titleField: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 56,
    overflow: 'hidden',
    paddingLeft: 14,
    paddingRight: 8,
  },
  titleIcon: {
    marginRight: 10,
  },
  titleInput: {
    color: activePalette.text,
    flex: 1,
    fontSize: 20,
    lineHeight: 26,
    minHeight: 60,
    paddingHorizontal: 0,
    paddingVertical: 0, fontWeight: '700', },
  titleDivider: {
    backgroundColor: activePalette.surface,
    height: 24,
    marginHorizontal: 8,
    width: 1,
  },
  voiceButton: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  reminderButton: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  summaryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  summaryChip: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 40,
    paddingLeft: 12,
    paddingRight: 8,
  },
  summaryChipGreen: {
    backgroundColor: 'rgba(14, 20, 14, 0.95)',
    borderColor: 'rgba(150, 212, 48, 0.42)',
  },
  summaryChipBlue: {
    backgroundColor: 'rgba(14, 18, 30, 0.95)',
    borderColor: 'rgba(92, 132, 255, 0.42)',
  },
  summaryTextBlock: {
    gap: 1,
    minWidth: 0,
  },
  summaryChipTitle: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  summaryChipTitleGreen: {
    color: activePalette.success,
  },
  summaryChipTitleBlue: {
    color: activePalette.info,
  },
  summaryChipSubtitle: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  summaryChipSubtitleGreen: {
    color: activePalette.success,
  },
  summaryChipSubtitleBlue: {
    color: activePalette.textSecondary,
  },
  summaryChipRemove: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    gap: 14,
    paddingBottom: 10,
  },
  descriptionCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 118,
    padding: 14,
  },
  descriptionLabel: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  descriptionInput: {
    color: activePalette.text,
    fontSize: 20,
    lineHeight: 26,
    minHeight: 72,
    padding: 0,
    textAlignVertical: 'top', fontWeight: '700', },
  toolsRow: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: 8,
  },
  tasksCard: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 72,
    paddingHorizontal: 10,
    width: 74,
  },
  tasksCardLabel: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  followCard: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 72,
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toolKicker: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  followValue: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: '700',
  },
  weightCard: {
    flex: 1.15,
    justifyContent: 'center',
    minWidth: 0,
    minHeight: 72,
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  weightRow: {
    marginTop: 2,
  },
  weightRowContent: {
    alignItems: 'center',
    gap: 6,
    paddingRight: 4,
  },
  weightChip: {
    alignItems: 'center',
    backgroundColor: activePalette.background,
    borderColor: '#6E8F28',
    borderRadius: 999,
    borderWidth: 1,
    height: 26,
    justifyContent: 'center',
    flexShrink: 0,
    width: 26,
  },
  weightChipSelected: {
    backgroundColor: activePalette.info,
    borderColor: activePalette.border,
  },
  weightChipText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  weightChipTextSelected: {
    color: activePalette.onAccent,
  },
  attachButton: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    height: 72,
    justifyContent: 'center',
    width: 48,
  },
  submitFooter: {
    marginTop: 2,
    paddingTop: 2,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: activePalette.success,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    minHeight: 58,
    paddingHorizontal: 18,
    ...shadow.card,
  },
  primaryButtonDisabled: {
    opacity: 0.72,
  },
  primaryButtonText: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  trackingOverlay: {
    backgroundColor: 'rgba(5, 8, 12, 0.72)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  trackingBackdrop: {
    flex: 1,
  },
  trackingSheet: {
    backgroundColor: activePalette.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  trackingHandle: {
    alignSelf: 'center',
    backgroundColor: activePalette.textMuted,
    borderRadius: 999,
    height: 4,
    marginBottom: 12,
    width: 44,
  },
  trackingHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  trackingHeaderIcon: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  trackingHeaderText: {
    flex: 1,
    gap: 3,
    paddingTop: 2,
  },
  trackingTitle: {
    color: activePalette.text,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  trackingSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  trackingSelectionText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  trackingClose: {
    alignItems: 'center',
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  trackingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  trackingOption: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 104,
    paddingHorizontal: 8,
    paddingTop: 12,
    width: '23.5%',
  },
  trackingOptionSelected: {
    borderColor: '#4DA3FF',
    backgroundColor: activePalette.surface,
  },
  trackingIconWrap: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    marginBottom: 10,
    width: 48,
  },
  trackingOptionLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    fontWeight: '500',
  },
  trackingOptionLabelSelected: {
    color: activePalette.onAccent,
    fontWeight: '700',
  },
  trackingInfoCard: {
    alignItems: 'flex-start',
    backgroundColor: activePalette.surface,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  trackingInfoTextBlock: {
    flex: 1,
    gap: 3,
  },
  trackingInfoText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  trackingInfoSubtext: {
    color: activePalette.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  floatingMenu: {
    bottom: 110,
    left: 14,
    position: 'absolute',
    width: 250,
    zIndex: 20,
  },
  centeredOverlay: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 30,
  },
  centeredBackdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  repeatCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 260,
    paddingHorizontal: 16,
    paddingVertical: 16,
    width: 238,
    ...shadow.card,
  },
  repeatCardTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: '500',
    marginBottom: spacing.lg,
  },
  repeatRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  repeatCountInput: {
    borderBottomColor: activePalette.border,
    borderBottomWidth: 1,
    color: activePalette.text,
    fontSize: 28,
    minWidth: 26,
    paddingBottom: 2,
    paddingHorizontal: 0,
    textAlign: 'center', fontWeight: '700', minHeight: 60, },
  repeatUnitButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    paddingVertical: 4,
  },
  repeatUnitButtonText: {
    color: activePalette.textSecondary,
    fontSize: 14,
  },
  repeatUnitMenu: {
    backgroundColor: activePalette.surface,
    marginBottom: spacing.md,
    marginLeft: 32,
    paddingVertical: spacing.xs,
    width: 124,
  },
  repeatUnitOption: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  repeatUnitOptionText: {
    color: activePalette.text,
    fontSize: 14,
  },
  repeatDaysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  repeatDayChip: {
    alignItems: 'center',
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  repeatDayChipSelected: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
  },
  repeatDayChipText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  repeatDayChipTextSelected: {
    color: activePalette.primaryText,
  },
  repeatActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 'auto',
  },
  repeatTextButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  repeatTextButtonLabel: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: '700',
  },
  dateMenu: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    ...shadow.card,
  },
  dateShortcut: {
    alignItems: 'center',
    borderBottomColor: activePalette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 46,
    paddingHorizontal: 14,
  },
  dateShortcutLabel: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: '500',
  },
  repeatShortcutLabelActive: {
    color: activePalette.onAccent,
    fontWeight: '700',
  },
});
