import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette as p } from '@/utils/activePalette';
import type { ValueInfo } from '@/utils/valueInfo';

type Props = {
  info: ValueInfo;
  children: React.ReactNode;
  style?: object;
};

export function InfoValue({ info, children, style }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable
        onPress={(event) => {
          event.stopPropagation?.();
          setVisible(true);
        }}
        accessibilityHint="Afficher l’origine de cette valeur"
        style={style}
      >
        {children}
      </Pressable>
      <ValueInfoSheet visible={visible} info={info} onClose={() => setVisible(false)} />
    </>
  );
}

export function ValueInfoSheet({ visible, info, onClose }: { visible: boolean; info: ValueInfo; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.icon}><Ionicons name="information-circle-outline" size={21} color={p.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>ORIGINE DE LA VALEUR</Text>
              <Text style={styles.title}>{info.label}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={19} color={p.text} /></Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.valueCard}>
              <Text style={styles.value}>{info.value}</Text>
              <Text style={styles.definition}>{info.definition}</Text>
            </View>

            <View style={styles.metaCard}>
              <Row label="Source" value={`${info.sourceType} · ${info.sourceLabel}`} />
              {info.personLabel ? <Row label="Personne" value={info.personLabel} /> : null}
              {info.period ? <Row label="Période" value={info.period} /> : null}
              {info.lastUpdated ? <Row label="Dernière mise à jour" value={info.lastUpdated} /> : null}
            </View>

            {info.formula ? (
              <View style={styles.block}>
                <Text style={styles.blockTitle}>Comment cette valeur est calculée</Text>
                <Text style={styles.blockText}>{info.formula}</Text>
              </View>
            ) : null}

            {info.details?.length ? (
              <View style={styles.block}>
                <Text style={styles.blockTitle}>Informations utiles</Text>
                {info.details.map((detail) => <Row key={`${detail.label}-${detail.value}`} label={detail.label} value={detail.value} />)}
              </View>
            ) : null}

            {info.note ? <Text style={styles.note}>{info.note}</Text> : null}
            <Text style={styles.footerNote}>Cette fiche explique la valeur sans la modifier.</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '86%', padding: 16, paddingBottom: 26 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  icon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 10, height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 18, fontWeight: '900', marginTop: 1 },
  close: { alignItems: 'center', height: 34, justifyContent: 'center', width: 34 },
  content: { gap: 9, paddingTop: 10 },
  valueCard: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 13, borderWidth: 1, padding: 12 },
  value: { color: p.text, fontSize: 24, fontWeight: '900' },
  definition: { color: p.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 3 },
  metaCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, gap: 7, padding: 10 },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'space-between', paddingVertical: 2 },
  rowLabel: { color: p.textMuted, flex: 1, fontSize: 12 },
  rowValue: { color: p.text, flex: 1.4, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  block: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, gap: 5, padding: 10 },
  blockTitle: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.5, textTransform: 'uppercase' },
  blockText: { color: p.textSecondary, fontSize: 12, lineHeight: 16 },
  note: { color: p.textMuted, fontSize: 12, fontStyle: 'italic', lineHeight: 16 },
  footerNote: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
});
