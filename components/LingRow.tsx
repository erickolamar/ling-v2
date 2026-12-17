import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from "@/utils/activePalette";
import { formatHumanDate } from "@/utils/date";
import { colors } from "@/utils/theme";
import {
  getElapsedRhythmTarget,
  type Task,
} from "@/utils/types";

export function LingRow({
  task,
  totalDone,
  onQuickSave,
  onToggleSelection,
  selected,
  selectionMode,
  onPress,
}: {
  task: Task;
  totalDone: number;
  onQuickSave?: (task: Task) => void;
  onToggleSelection: (task: Task) => void;
  selected: boolean;
  selectionMode: boolean;
  onPress: () => void;
}) {
  const longPressTriggered = useRef(false);

  useEffect(() => {
    longPressTriggered.current = false;
  }, [selectionMode, task.id]);

  const startValue = task.valueConfig.simpleStartValue ?? 0;
  const absoluteTotal =
    task.trackingType === "simple" ? startValue + totalDone : totalDone;
  const achievedValue =
    task.trackingType === "simple" ? totalDone : absoluteTotal;
  const rhythmTarget = getElapsedRhythmTarget(task);
  const cadenceOk =
    achievedValue >= rhythmTarget || absoluteTotal >= task.targetValue;
  const subtitle =
    task.trackingType === "simple"
      ? `A faire : ${formatHumanDate(task.endDate)}`
      : `Objectif : ${formatCompactNumber(task.targetValue)} avant le ${formatHumanDate(task.endDate)}`;

  return (
    <View style={[styles.row, selected && styles.rowSelected]}>
      <Pressable
        delayLongPress={350}
        onLongPress={() => {
          longPressTriggered.current = true;
          onToggleSelection(task);
        }}
        onPress={() => {
          if (longPressTriggered.current) {
            longPressTriggered.current = false;
            return;
          }
          if (selectionMode) {
            onToggleSelection(task);
            return;
          }
          onPress();
        }}
        style={styles.rowLead}
      >
        <View style={styles.rowIconWrap}>
          <Ionicons
            name={
              selectionMode
                ? selected
                  ? "checkmark-circle"
                  : "ellipse-outline"
                : task.status === "completed"
                  ? "checkmark-outline"
                  : "trending-up-outline"
            }
            size={17}
            color={
              selectionMode
                ? selected
                  ? colors.primary
                  : "#8A92A0"
                : "#AAB3C1"
            }
          />
        </View>
        <View style={styles.rowCopy}>
          <View style={styles.rowTitleLine}>
            <Text style={styles.rowTitle}>{task.title}</Text>
            {task.pinned ? (
              <Ionicons name="bookmark" size={13} color={colors.primary} />
            ) : null}
          </View>
          <Text style={styles.rowMeta}>{subtitle}</Text>
        </View>
      </Pressable>

      {selectionMode ? (
        <View style={styles.rowRight}>
          <Text style={styles.rowValue}>{formatCompactNumber(absoluteTotal)}</Text>
          <Text
            style={[
              styles.rowRhythm,
              cadenceOk ? styles.rowRhythmGood : styles.rowRhythmAlert,
            ]}
          >
            Rythme : {formatCompactNumber(rhythmTarget)}
          </Text>
        </View>
      ) : (
        onQuickSave ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            style={styles.rowRight}
            onPress={() => onQuickSave(task)}
          >
            <Text style={styles.rowValue}>{formatCompactNumber(absoluteTotal)}</Text>
            <Text
              style={[
                styles.rowRhythm,
                cadenceOk ? styles.rowRhythmGood : styles.rowRhythmAlert,
              ]}
            >
              Rythme : {formatCompactNumber(rhythmTarget)}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.rowRight}>
            <Text style={styles.rowValue}>{formatCompactNumber(absoluteTotal)}</Text>
            <Text
              style={[
                styles.rowRhythm,
                cadenceOk ? styles.rowRhythmGood : styles.rowRhythmAlert,
              ]}
            >
              Rythme : {formatCompactNumber(rhythmTarget)}
            </Text>
          </View>
        )
      )}
    </View>
  );
}

function formatCompactNumber(value: number) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safeValue * 100) / 100;
  return rounded.toLocaleString("fr-FR", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 14,
    elevation: 1,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  rowSelected: {
    backgroundColor: activePalette.surface,
    borderColor: colors.primary,
  },
  rowLead: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12,
    minWidth: 0,
    alignSelf: "stretch",
    paddingRight: 12,
  },
  rowIconWrap: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  rowCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  rowTitleLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  rowMeta: {
    color: activePalette.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  rowRight: {
    alignItems: "flex-end",
    alignSelf: "stretch",
    justifyContent: "center",
    minWidth: 92,
  },
  rowValue: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "800",
    lineHeight: 24,
  },
  rowRhythm: {
    fontSize: 12,
    marginTop: 4,
  },
  rowRhythmGood: {
    color: activePalette.primary,
  },
  rowRhythmAlert: {
    color: activePalette.danger,
  },
});
