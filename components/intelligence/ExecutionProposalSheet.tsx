import { Ionicons } from '@expo/vector-icons';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { getLingIcon } from '@/utils/lingIcons';
import { getTrackingTypeLabel, type Task } from '@/utils/types';
import type { SmartParse } from '@/utils/smartInput';

type Props = {
  visible: boolean;
  task: Task | null;
  parse: SmartParse | null;
  onClose: () => void;
  onExecute: () => void;
  onContinue: () => void;
  onChooseAnother: () => void;
};

export function ExecutionProposalSheet({ visible, task, parse, onClose, onExecute, onContinue, onChooseAnother }: Props) {
  if (!task || !parse) return null;
  const icon = getLingIcon(task);
  const value = parse.value !== undefined ? `${parse.value}${parse.unit ? ` ${parse.unit}` : ''}` : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={[styles.icon, { backgroundColor: icon.background }]}>
              <Ionicons name={icon.icon} size={22} color={icon.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>EXÉCUTION PROPOSÉE</Text>
              <Text style={styles.title} numberOfLines={2}>{task.title}</Text>
              <Text style={styles.meta}>{getTrackingTypeLabel(task.trackingType)}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={19} color={p.text} /></Pressable>
          </View>

          <View style={styles.summary}>
            {value ? <Row label="Valeur comprise" value={value} accent /> : null}
            <Row label="Date" value={formatHumanDate(parse.date)} />
            <Row label="Intention" value="Exécuter cette Ling" />
          </View>

          <Text style={styles.hint}>Ling a reconnu cette Ling dans votre phrase. Vous pouvez exécuter directement ou continuer la saisie.</Text>

          <View style={styles.actions}>
            <Pressable onPress={onContinue} style={styles.secondary}>
              <Ionicons name="create-outline" size={16} color={p.text} />
              <Text style={styles.secondaryText}>Continuer la saisie</Text>
            </Pressable>
            <Pressable onPress={onExecute} style={styles.primary}>
              <Ionicons name="play" size={16} color={p.background} />
              <Text style={styles.primaryText}>Exécuter</Text>
            </Pressable>
          </View>
          <Pressable onPress={onChooseAnother} style={styles.link}>
            <Text style={styles.linkText}>Choisir une autre Ling</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, accent && { color: p.primary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, gap: 10, padding: 16, paddingBottom: 26 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 3, width: 38 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  icon: { alignItems: 'center', borderRadius: 11, height: 42, justifyContent: 'center', width: 42 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 16, fontWeight: '900', marginTop: 1 },
  meta: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  close: { alignItems: 'center', height: 32, justifyContent: 'center', width: 32 },
  summary: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, gap: 6, padding: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowLabel: { color: p.textSecondary, fontSize: 12 },
  rowValue: { color: p.text, fontSize: 12, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  actions: { flexDirection: 'row', gap: 7 },
  secondary: { alignItems: 'center', borderColor: p.border, borderRadius: 9, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 4, height: 44, justifyContent: 'center' },
  secondaryText: { color: p.text, fontSize: 12, fontWeight: '700' },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flex: 1, flexDirection: 'row', gap: 4, height: 44, justifyContent: 'center' },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
  link: { alignItems: 'center', paddingVertical: 5 },
  linkText: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
});
