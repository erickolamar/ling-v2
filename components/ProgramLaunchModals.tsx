import { StyleSheet, Text, View } from 'react-native';

import {
  ProgramActionTile,
  ProgramButton,
  ProgramModal,
  ProgramReminderBox,
  ProgramRows,
  ProgramWarning,
  gold,
} from '@/components/program-ui/ProgramUi';
import {
  longDate,
  sessionDueTitle,
  sessionLaunchTitle,
  summarizeProgramSchedule,
  timeRange,
} from '@/components/program-ui/programUtils';
import type { ProgramSessionV2 } from '@/utils/reformV2';

type ProgramScheduleSummary = NonNullable<ReturnType<typeof summarizeProgramSchedule>>;

/**
 * Modale « Lancer le programme ? » — affichée sur l'écran avant lancement.
 * « Lancer maintenant » démarre immédiatement la première séance.
 */
export function LaunchProgramModal({ visible, programTitle, schedule, launchMode, busy, error, onClose, onLaunchNow }: {
  visible: boolean;
  programTitle: string;
  schedule: ProgramScheduleSummary;
  launchMode?: 'manual' | 'confirmation';
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onLaunchNow: () => void;
}) {
  const close = () => { if (!busy) onClose(); };
  const first = schedule.first;
  const warning = launchMode === 'confirmation'
    ? `À l’heure prévue (${longDate(first.date)} à ${first.startTime}), le système lancera la séance et vous demandera une confirmation. « Lancer maintenant » démarre la première séance immédiatement.`
    : `Le lancement est prévu le ${longDate(first.date)} à ${first.startTime}. « Lancer maintenant » démarre la première séance immédiatement ; le retard sera calculé depuis l’heure prévue.`;
  return (
    <ProgramModal
      visible={visible}
      onClose={close}
      dismissible={!busy}
      icon="play"
      title="Lancer le programme ?"
      subtitle={<>
        Vous êtes sur le point de lancer le programme{'\n'}
        <Text style={styles.subtitleAccent}>« {programTitle} »</Text>.
      </>}
      error={error}
      footer={<>
        <ProgramButton label="Annuler" variant="line" onPress={close} disabled={busy} style={styles.flexOne} />
        <ProgramButton label="Lancer maintenant" icon="play" onPress={onLaunchNow} busy={busy} style={styles.flexWide} />
      </>}
    >
      <ProgramRows data={[
        { icon: 'calendar-outline', label: 'Période', value: schedule.periodLabel, tone: 'text' },
        { icon: 'repeat-outline', label: 'Fréquence', value: schedule.frequencyLabel, tone: 'text' },
        { icon: 'time-outline', label: 'Heures', value: schedule.hoursLabel, tone: 'gold' },
        { icon: 'list-outline', label: 'Occurrences', value: schedule.occurrencesLabel, tone: 'gold' },
      ]} />
      <ProgramWarning>{warning}</ProgramWarning>
    </ProgramModal>
  );
}

/**
 * Modale « Lancer la séance x ? » — lancement manuel depuis l'inter-séance.
 * En mode automatique avec confirmation, avant l'heure prévue, la même modale
 * explique que le lancement se fera à l'heure prévue (bouton désactivé).
 */
export function LaunchSessionModal({ visible, session, waiting, busy, error, onClose, onLaunch }: {
  visible: boolean;
  session?: ProgramSessionV2;
  waiting?: boolean;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onLaunch: () => void;
}) {
  if (!session) return null;
  const close = () => { if (!busy) onClose(); };
  const objective = session.objective?.trim() || 'Objectif libre';
  return (
    <ProgramModal
      visible={visible}
      onClose={close}
      dismissible={!busy}
      floatingIcon="calendar-outline"
      title={sessionLaunchTitle(session.title)}
      subtitle={waiting
        ? `Le lancement est prévu le ${longDate(session.date)} à ${session.startTime}.`
        : 'Cette action marquera le début de la séance.'}
      error={error}
      footer={<>
        <ProgramButton label="Annuler" variant="line" onPress={close} disabled={busy} style={styles.flexOne} />
        <ProgramButton
          label="Lancer la séance"
          icon="play"
          onPress={onLaunch}
          disabled={waiting || busy}
          style={styles.flexWide}
        />
      </>}
    >
      <ProgramRows data={[
        { icon: 'calendar-outline', label: 'Date', value: longDate(session.date), tone: 'text' },
        { icon: 'time-outline', label: 'Heure prévue', value: timeRange(session.startTime, session.endTime), tone: 'text' },
        { icon: 'flag-outline', label: 'Objectif', value: objective, tone: 'text' },
      ]} />
      {waiting ? (
        <ProgramWarning>
          En mode automatique avec confirmation, la séance s’ouvrira à l’heure prévue : vous pourrez confirmer l’heure,
          modifier l’heure, reporter ou annuler la séance.
        </ProgramWarning>
      ) : null}
      <ProgramReminderBox title="Rappel">
        Le retard sera calculé à partir de l’heure prévue de début.
      </ProgramReminderBox>
    </ProgramModal>
  );
}

/**
 * Modale « Confirmation à l'heure prévue » — mode automatique avec confirmation.
 * Quatre actions : confirmer l'heure, modifier l'heure (départ réel), reporter, annuler.
 */
export function AutoConfirmModal({ visible, session, busy, error, onClose, onConfirm, onEditTime, onPostpone, onCancel }: {
  visible: boolean;
  session?: ProgramSessionV2;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
  onEditTime: () => void;
  onPostpone: () => void;
  onCancel: () => void;
}) {
  if (!session) return null;
  const close = () => { if (!busy) onClose(); };
  const objective = session.objective?.trim() || 'Objectif libre';
  return (
    <ProgramModal
      visible={visible}
      onClose={close}
      dismissible={!busy}
      floatingIcon="notifications-outline"
      title={sessionDueTitle(session.title)}
      subtitle={`Confirmez le lancement prévu à ${session.startTime}.`}
      error={error}
    >
      <ProgramRows data={[
        { icon: 'time-outline', label: 'Heure prévue', value: timeRange(session.startTime, session.endTime), tone: 'text' },
        { icon: 'flag-outline', label: 'Objectif', value: objective, tone: 'text' },
      ]} />
      <View style={styles.actionRow}>
        <ProgramActionTile icon="checkmark" label="Confirmer l’heure" tone="ok" onPress={onConfirm} disabled={busy} style={styles.flexOne} />
        <ProgramActionTile icon="create-outline" label="Modifier l’heure" tone="soon" onPress={onEditTime} disabled={busy} style={styles.flexOne} />
      </View>
      <View style={styles.actionRow}>
        <ProgramActionTile icon="repeat-outline" label="Reporter la séance" tone="warn" onPress={onPostpone} disabled={busy} style={styles.flexOne} />
        <ProgramActionTile icon="close" label="Annuler la séance" tone="bad" onPress={onCancel} disabled={busy} style={styles.flexOne} />
      </View>
      <ProgramWarning>
        Dans ce mode, la séance est considérée comme lancée dès l’heure prévue. « Modifier l’heure » permet
        d’indiquer l’heure réelle de départ.
      </ProgramWarning>
    </ProgramModal>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  flexWide: { flex: 1.7 },
  subtitleAccent: { color: gold, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
});
