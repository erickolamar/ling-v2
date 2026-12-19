import type { PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '@/utils/theme';

export function ScreenContainer({
  children,
  scrollable = true,
  includeBottomInset = true,
  includeTopInset = false,
}: PropsWithChildren<{ scrollable?: boolean; includeBottomInset?: boolean; includeTopInset?: boolean }>) {
  const safeAreaEdges: Edge[] = [
    'left', 'right',
    ...(includeBottomInset ? (['bottom'] as Edge[]) : []),
    ...(includeTopInset ? (['top'] as Edge[]) : []),
  ];

  if (scrollable) {
    return (
      <SafeAreaView edges={safeAreaEdges} style={styles.safeArea}>
        <ScrollView
        bounces={false}
        overScrollMode="never"
          style={styles.scroll}
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.content}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={safeAreaEdges} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardAvoiding}
      >
        <View style={styles.contentFill}>{children}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  keyboardAvoiding: { flex: 1 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: 140 },
  contentFill: { flex: 1, minHeight: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
});
