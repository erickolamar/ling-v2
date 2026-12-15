import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { activePalette as p } from '@/utils/activePalette';
import { Press } from './Press';

/**
 * Barre unique en haut de chaque fenêtre : retour, titre, une pastille utile, menu options.
 * Règle de la refonte : une ligne, pas plus ; tout le reste va dans OptionsSheet.
 */
export function ScreenBar({ title, subtitle, onBack, pill, onPill, onOptions, leading }: {
  title: string; subtitle?: string; onBack?: () => void; pill?: string; onPill?: () => void; onOptions?: () => void; leading?: React.ReactNode;
}) {
  return (
    <View style={styles.bar}>
      {onBack ? (
        <Press accessibilityLabel="Retour" onPress={onBack} style={styles.icon}><Ionicons color={p.text} name="chevron-back" size={22} /></Press>
      ) : leading ?? null}
      <View style={styles.text}>
        <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={styles.sub}>{subtitle}</Text> : null}
      </View>
      {pill ? (
        <Press accessibilityRole="button" accessibilityLabel={`${pill}. Ouvrir les options`} onPress={onPill ?? onOptions} feedback="select" style={styles.pill}>
          <Text style={styles.pillText}>{pill}</Text>
          <Ionicons color={p.primary} name="chevron-down" size={14} />
        </Press>
      ) : null}
      {onOptions ? (
        <Press accessibilityLabel="Options" onPress={onOptions} feedback="select" style={styles.icon}><Ionicons color={p.text} name="ellipsis-horizontal" size={22} /></Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 52 },
  icon: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  text: { flex: 1, minWidth: 0, paddingLeft: 4 },
  title: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  sub: { color: p.textMuted, fontSize: 13 },
  pill: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, flexDirection: 'row', gap: 4, minHeight: 36, paddingHorizontal: 12 },
  pillText: { color: p.primary, fontSize: 13.5, fontWeight: '800' },
});
