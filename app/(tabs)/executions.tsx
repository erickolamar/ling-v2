import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { PinButton } from '@/components/PinButton';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAuth } from '@/providers/AuthProvider';
import {
  isReportOpened,
  markReportOpened,
  subscribeLingReports,
  subscribeOpenedReports,
  type LingReportItem,
} from '@/services/reportsInboxService';
import { addDays, dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import { logAppError } from '@/utils/logger';
import { activePalette } from '@/utils/activePalette';
import { radii, spacing } from '@/utils/theme';

const colors = {
  background: activePalette.background,
  surface: activePalette.surface,
  surfaceSecondary: activePalette.surfaceSecondary,
  text: activePalette.text,
  subtleText: activePalette.textSecondary,
  primary: activePalette.primary,
  border: activePalette.border,
  muted: activePalette.surfaceSecondary,
};
import { getTrackingIconName } from '@/utils/trackingIcons';
import { getTrackingTypeLabel } from '@/utils/types';

const AVATAR_COLORS = ['#205CFF', '#0E9F6E', '#F59E0B', '#7C3AED', '#EF4444', '#14B8A6'];

export default function ExecutionsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<LingReportItem[]>([]);
  const [openedRefreshKey, setOpenedRefreshKey] = useState(0);
  const [reportFilter, setReportFilter] = useState<'all' | 'unread' | 'action'>('all');
  const [reportQuery, setReportQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const visibleItems = useMemo(() => {
    const query = reportQuery.trim().toLocaleLowerCase('fr');
    return items.filter((item) => {
      if (reportFilter === 'unread' && isReportOpened(item.id)) return false;
      if (reportFilter === 'action' && !item.actionLabel) return false;
      if (!query) return true;
      return `${item.taskTitle} ${item.taskDescription ?? ''} ${
        item.ownerDisplayName ?? ''
      } ${item.ownerEmail ?? ''} ${item.trackingType}`
        .toLocaleLowerCase('fr')
        .includes(query);
    });
  }, [items, reportFilter, reportQuery, openedRefreshKey]);
  const reportSections = useMemo(() => {
    const grouped = new Map<string, LingReportItem[]>();
    const needsAction = visibleItems.filter((item) => item.actionLabel);
    visibleItems.forEach((item) => {
      if (item.actionLabel) return;
      const current = grouped.get(item.date);
      if (current) {
        current.push(item);
      } else {
        grouped.set(item.date, [item]);
      }
    });

    const today = todayKey();
    const yesterday = addDays(today, -1);

    const dated = Array.from(grouped.entries())
      .sort(
        (left, right) =>
          dateKeyToDate(right[0]).getTime() - dateKeyToDate(left[0]).getTime()
      )
      .map(([date, sectionItems]) => ({
        date,
        label:
          date === today
            ? "Aujourd'hui"
            : date === yesterday
              ? 'Hier'
              : formatHumanDate(date),
        items: sectionItems,
      }));
    return needsAction.length ? [{ date: 'action', label: 'À compléter', items: needsAction }, ...dated] : dated;
  }, [visibleItems]);
  const unreadCount = items.filter((item) => !isReportOpened(item.id)).length;
  const needsActionCount = items.filter((item) => item.actionLabel).length;

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setItems([]);
      setLoading(false);
      setError(null);
      return undefined;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeLingReports(
      (reports) => {
        setItems(reports);
        setLoading(false);
      },
      (serviceError) => {
        logAppError('ExecutionsScreen.subscribeLingReports', serviceError);
        setError(serviceError.message);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [authLoading, user]);

  useEffect(() => {
    const unsubscribe = subscribeOpenedReports(() => setOpenedRefreshKey((current) => current + 1));
    return () => {
      unsubscribe();
    };
  }, []);

  const markAllRead = () => {
    items.forEach((item) => markReportOpened(item.id));
    setOpenedRefreshKey((current) => current + 1);
  };

  const openReport = (item: LingReportItem) => {
    markReportOpened(item.id);
    router.push({
      pathname: '/reportDetail',
      params: { taskId: item.taskId, executionId: item.executionId },
    });
  };

  return (
    <ScreenContainer scrollable={false} includeBottomInset={false}>
      <ScrollView
        bounces={false}
        overScrollMode="never"
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingBottom: 140 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.subtitleRow}>
            <Ionicons name="mail-unread-outline" size={16} color={colors.primary} />
            <Text style={styles.subtitle}>{unreadCount} non lus</Text>
            <View style={{ marginLeft: 'auto' }}><PinButton title="Rapports" /></View>
          </View>
        </View>

        <View style={styles.filterRow}>
          {needsActionCount || reportFilter === 'action' ? (
            <Pressable accessibilityRole="button" onPress={() => setReportFilter('action')}
              style={[styles.filterChip, reportFilter === 'action' && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, reportFilter === 'action' && styles.filterChipTextActive]}>À compléter {needsActionCount}</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => setReportFilter('all')}
            style={[styles.filterChip, reportFilter === 'all' && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, reportFilter === 'all' && styles.filterChipTextActive]}>
              Tous
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReportFilter('unread')}
            style={[styles.filterChip, reportFilter === 'unread' && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, reportFilter === 'unread' && styles.filterChipTextActive]}>
              Non lus {unreadCount}
            </Text>
          </Pressable>
          {unreadCount > 0 ? (
            <Pressable accessibilityRole="button" onPress={markAllRead} style={styles.markAllButton}>
              <Ionicons name="checkmark-done-outline" size={16} color={colors.primary} />
              <Text style={styles.markAllText}>Tout lire</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={activePalette.textMuted}/>
          <TextInput
            accessibilityLabel="Rechercher dans les rapports"
            placeholder="Rechercher un rapport, une Ling…"
            placeholderTextColor={activePalette.textMuted}value={reportQuery}
            onChangeText={setReportQuery}
            style={styles.searchInput}
            autoCorrect={false}
            returnKeyType="search"
          />
          {reportQuery ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
              onPress={() => setReportQuery('')}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={activePalette.textMuted}/>
            </Pressable>
          ) : null}
        </View>

        {error ? (
          <ErrorState title="Impossible de charger les rapports" description={error} />
        ) : loading ? (
          <LoadingState label="Chargement des rapports..." />
        ) : visibleItems.length === 0 ? (
          <EmptyState
            title={
              reportFilter === 'unread'
                ? 'Tous les rapports sont lus'
                : reportFilter === 'action' ? 'Aucun rapport à compléter' : 'Aucun rapport'
            }
            description={
              reportFilter === 'unread'
                ? 'Passe en « Tous » pour revoir les rapports déjà ouverts.'
                : reportFilter === 'action' ? 'Retrouvez les résultats dans « Tous ».' : 'Les rapports ouverts restent visibles dans la liste.'
            }
          />
        ) : (
          <View style={styles.sections}>
            {reportSections.map((section) => (
              <View key={section.date} style={styles.section}>
                <Text style={styles.sectionTitle}>{section.label}</Text>
                <View style={styles.sectionCard}>
                  {section.items.map((item, index) => {
                    const opened = isReportOpened(item.id);
                    const taskLabel =
                      item.taskTitle.trim() ||
                      getTrackingTypeLabel(item.trackingType);
                    const avatarColor = activePalette.primaryContainer;
                    const isRead = opened;
                    const titleStyle = isRead ? styles.rowPrimaryRead : styles.rowPrimaryUnread;
                    const secondaryStyle = isRead ? styles.rowSecondaryRead : styles.rowSecondaryUnread;

                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => openReport(item)}
                        android_ripple={{ color: activePalette.surfaceSecondary}}
                        style={({ pressed }) => [
                          styles.row,
                          index < section.items.length - 1 && styles.rowDivider,
                          opened && styles.rowOpened,
                          pressed && styles.rowPressed,
                        ]}
                      >
                        <View style={styles.rowIndicatorWrap}>
                          <View
                            style={[
                              styles.rowIndicator,
                              opened && styles.rowIndicatorOpened,
                            ]}
                          />
                        </View>

                        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                          <Ionicons name={getTrackingIconName(item.trackingType)} size={18} color={activePalette.primary} />
                        </View>

                        <View style={styles.rowBody}>
                          <Text style={titleStyle} numberOfLines={1}>
                            {taskLabel}
                          </Text>
                          <Text style={secondaryStyle} numberOfLines={1}>
                            {formatReportDateTime(item)}
                          </Text>
                          {item.actionLabel ? <Text style={styles.actionLabel}>{item.actionLabel}</Text> : null}
                        </View>

                        <View style={styles.rowSide}>
                          <View style={styles.valuePill}>
                            <Text style={styles.valuePillText}>{item.displayValue}</Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

function getAvatarColor(title: string) {
  const source = title.trim().toLowerCase();
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function formatReportDateTime(item: LingReportItem) {
  const dateLabel = formatHumanDate(item.date);
  const timeSource = item.createdAt ?? item.date;
  const timeLabel = new Date(timeSource).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${dateLabel} - ${timeLabel}`;
}

const styles = StyleSheet.create({
  actionLabel: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  content: { gap: spacing.lg, paddingBottom: spacing.lg, paddingTop: spacing.xs },
  header: { gap: 2, paddingHorizontal: spacing.xs },
  headerText: { gap: 2 },
  title: { color: colors.text, fontSize: 28, fontWeight: '900', letterSpacing: -0.4 },
  searchRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  searchInput: {
    color: activePalette.text,
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  filterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  filterChipActive: {
    backgroundColor: 'rgba(241, 199, 119, 0.12)',
    borderColor: 'rgba(241, 199, 119, 0.42)',
  },
  filterChipText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: activePalette.primary,
    fontWeight: '800',
  },
  markAllButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginLeft: 'auto',
    paddingVertical: 8,
  },
  markAllText: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  subtitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  subtitle: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  sections: { gap: spacing.lg },
  section: { gap: spacing.sm },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    paddingHorizontal: spacing.xs,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 70,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowOpened: { opacity: 0.92 },
  rowDivider: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowPressed: { backgroundColor: activePalette.surfaceSecondary},
  rowIndicatorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 10,
  },
  rowIndicator: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 7,
    width: 7,
  },
  rowIndicatorOpened: { opacity: 0.3 },
  avatar: {
    alignItems: 'center',
    borderRadius: 999,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  avatarText: { color: activePalette.onAccent, fontSize: 15, fontWeight: '800' },
  rowBody: { flex: 1, gap: 2, minWidth: 0 },
  rowPrimaryUnread: { color: colors.text, fontSize: 15, fontWeight: '800' },
  rowPrimaryRead: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowSecondaryUnread: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    opacity: 0.9,
  },
  rowSecondaryRead: {
    color: colors.subtleText,
    fontSize: 14,
    fontWeight: '500',
  },
  rowTertiaryUnread: {
    color: colors.subtleText,
    fontSize: 13,
    fontWeight: '500',
  },
  rowTertiaryRead: {
    color: colors.subtleText,
    fontSize: 13,
    fontWeight: '400',
  },
  rowSide: {
    alignSelf: 'stretch',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    minWidth: 100,
    paddingVertical: 2,
  },
  rowTime: {
    color: colors.subtleText,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  valuePill: {
    alignItems: 'center',
    backgroundColor: colors.muted,
    borderRadius: 999,
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  valuePillText: { color: colors.text, fontSize: 14, fontWeight: '800' },
});
