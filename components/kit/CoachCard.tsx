import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { activePalette as p } from '@/utils/activePalette';
import type { CoachAdvice } from '@/utils/coach';
import { Enter } from './Enter';
import { Press } from './Press';

const ICON: Record<CoachAdvice['tone'], keyof typeof Ionicons.glyphMap> = {
  start: 'sparkles-outline', push: 'flash-outline', focus: 'play-circle-outline', next: 'trending-up-outline', win: 'trophy-outline', close: 'moon-outline',
};

/**
 * Conseil du moment, volontairement discret : une ligne fine (icône + phrase).
 * Un toucher déplie l'explication et l'action ; l'espace reste aux informations essentielles.
 */
export function CoachCard({ advice, onAction }: { advice: CoachAdvice; onAction: () => void }) {
  const [open, setOpen] = useState(advice.tone === 'start');
  const warm = advice.tone === 'push' || advice.tone === 'close';
  const tint = warm ? p.warning : p.primary;
  return (
    <Enter index={1}>
      <View style={styles.wrap}>
        <Press accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Conseil du coach : ${advice.title}`} feedback="select" onPress={() => setOpen((v) => !v)} scale={0.99} style={styles.line}>
          <Ionicons color={tint} name={ICON[advice.tone]} size={18} />
          <Text numberOfLines={1} style={styles.title}>{advice.title}</Text>
          <Ionicons color={p.textMuted} name={open ? 'chevron-up' : 'chevron-down'} size={16} />
        </Press>
        {open ? (
          <View style={styles.more}>
            <Text style={styles.text}>{advice.body}</Text>
            <Press accessibilityRole="button" onPress={onAction} style={styles.action}>
              <Text style={[styles.actionText, { color: tint }]}>{advice.actionLabel}</Text>
              <Ionicons color={tint} name="arrow-forward" size={15} />
            </Press>
          </View>
        ) : null}
      </View>
    </Enter>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: p.surfaceSecondary, borderRadius: 16, marginTop: 10, overflow: 'hidden' },
  line: { alignItems: 'center', flexDirection: 'row', gap: 9, minHeight: 44, paddingHorizontal: 12 },
  title: { color: p.textSecondary, flex: 1, fontSize: 13.5, fontWeight: '700', letterSpacing: -0.1 },
  more: { gap: 2, paddingBottom: 6, paddingHorizontal: 12 },
  text: { color: p.textSecondary, fontSize: 13.5, lineHeight: 19 },
  action: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 6, minHeight: 44 },
  actionText: { fontSize: 14, fontWeight: '800' },
});
