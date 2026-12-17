import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from '@/utils/activePalette';

function toKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parse(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function CalendarSheet({
  visible,
  title,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const initial = parse(value);
  const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(month.getFullYear(), month.getMonth(), index - offset + 1);
      return { date: day, inMonth: day.getMonth() === month.getMonth() };
    });
  }, [month]);
  const monthLabel = month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <View style={styles.monthRow}>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={styles.nav}>
              <Ionicons name="chevron-back" size={18} color={activePalette.text} />
            </Pressable>
            <Text style={styles.monthLabel}>{monthLabel}</Text>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={styles.nav}>
              <Ionicons name="chevron-forward" size={18} color={activePalette.text} />
            </Pressable>
          </View>
          <View style={styles.weekdays}>
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((day, index) => (
              <Text key={`${day}-${index}`} style={styles.weekday}>{day}</Text>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((cell, index) => {
              const selected = toKey(cell.date) === value;
              return (
                <Pressable
                  key={index}
                  onPress={() => {
                    onSelect(toKey(cell.date));
                    onClose();
                  }}
                  style={[styles.day, selected && styles.daySelected, !cell.inMonth && { opacity: 0.32 }]}
                >
                  <Text style={[styles.dayText, selected && styles.dayTextSelected]}>{cell.date.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={onClose} style={styles.close}><Text style={styles.closeText}>Annuler</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function TimeSheet({
  visible,
  title,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const [hour, setHour] = useState(value?.split(':')[0] ?? '08');
  const [minute, setMinute] = useState(value?.split(':')[1] ?? '00');
  const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
  const minutes = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.timePreview}>{hour}:{minute}</Text>
          <View style={styles.timeColumns}>
            <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
              {hours.map((item) => (
                <Pressable key={item} onPress={() => setHour(item)} style={[styles.timeCell, hour === item && styles.timeCellSelected]}>
                  <Text style={[styles.timeText, hour === item && styles.timeTextSelected]}>{item}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.timeSeparator}>:</Text>
            <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
              {minutes.map((item) => (
                <Pressable key={item} onPress={() => setMinute(item)} style={[styles.timeCell, minute === item && styles.timeCellSelected]}>
                  <Text style={[styles.timeText, minute === item && styles.timeTextSelected]}>{item}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <Pressable
            onPress={() => {
              onSelect(`${hour}:${minute}`);
              onClose();
            }}
            style={styles.confirm}
          >
            <Text style={styles.confirmText}>Valider {hour}:{minute}</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.close}><Text style={styles.closeText}>Annuler</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 8, padding: 16, paddingTop: 10 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 4, width: 38 },
  title: { color: activePalette.text, fontSize: 19, fontWeight: '800' },
  monthRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  nav: { alignItems: 'center', height: 36, justifyContent: 'center', width: 36 },
  monthLabel: { color: activePalette.text, fontSize: 13, fontWeight: '800', textTransform: 'capitalize' },
  weekdays: { flexDirection: 'row' },
  weekday: { color: activePalette.textMuted, flex: 1, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  day: { alignItems: 'center', borderRadius: 999, height: 38, justifyContent: 'center', width: '14.28%' },
  daySelected: { backgroundColor: activePalette.primary },
  dayText: { color: activePalette.text, fontSize: 12 },
  dayTextSelected: { color: activePalette.primaryText, fontWeight: '800' },
  close: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, height: 42, justifyContent: 'center' },
  closeText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  timePreview: { color: activePalette.primary, fontSize: 28, fontWeight: '900', textAlign: 'center' },
  timeColumns: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center' },
  timeCell: { alignItems: 'center', borderRadius: 8, height: 36, justifyContent: 'center', width: 56 },
  timeCellSelected: { backgroundColor: activePalette.primaryContainer },
  timeText: { color: activePalette.textSecondary, fontSize: 13 },
  timeTextSelected: { color: activePalette.primary, fontWeight: '800' },
  timeSeparator: { color: activePalette.textMuted, fontSize: 20, fontWeight: '800' },
  confirm: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 11, height: 46, justifyContent: 'center', marginTop: 4 },
  confirmText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '800' },
});
