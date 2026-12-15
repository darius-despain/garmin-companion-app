import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { GapAnalysis } from "../../analytics/analytics";
import type { DashboardSnapshot } from "../dashboardModel";
import { getTonePalette, theme, type SemanticTone } from "../theme";

interface GapDiagnosisCardProps {
  snapshot: DashboardSnapshot;
}

function priorityToTone(priority: GapAnalysis["priority"]): SemanticTone {
  if (priority === "High") return "recover";
  if (priority === "Medium") return "cruise";
  return "push";
}

export function GapDiagnosisCard({ snapshot }: GapDiagnosisCardProps) {
  const { hasAnyData, gaps } = snapshot;
  const primaryPalette = getTonePalette(priorityToTone(gaps.priority));

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.eyebrow}>GAP DIAGNOSIS & FOCUS</Text>
        {hasAnyData ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: primaryPalette.surface, borderColor: primaryPalette.border },
            ]}
          >
            <Text style={[styles.badgeText, { color: primaryPalette.text }]}>
              {gaps.priority} Priority
            </Text>
          </View>
        ) : null}
      </View>

      {!hasAnyData ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No data available yet</Text>
          <Text style={styles.emptyBody}>
            Sync Garmin data or turn on Sample Data to run gap diagnostics.
          </Text>
        </View>
      ) : (
        <>
          <View
            style={[
              styles.primaryCallout,
              {
                borderLeftColor: primaryPalette.solid,
                backgroundColor: primaryPalette.surface,
                borderColor: primaryPalette.border,
              },
            ]}
          >
            <Text style={styles.primaryTitle}>{gaps.primary_gap}</Text>
            <Text style={styles.primaryDetails}>{gaps.details}</Text>
          </View>

          {gaps.all_gaps.length > 1 ? (
            <View style={styles.additionalSection}>
              <Text style={styles.additionalHeading}>Additional Areas to Monitor</Text>
              <View style={styles.additionalList}>
                {gaps.all_gaps.slice(1).map((gap) => {
                  const palette = getTonePalette(priorityToTone(gap.priority));
                  return (
                    <View
                      key={`${gap.type}-${gap.title}`}
                      style={[styles.additionalItem, { borderLeftColor: palette.solid }]}
                    >
                      <View style={styles.additionalItemHeader}>
                        <Text style={styles.additionalItemTitle}>{gap.title}</Text>
                        <Text style={[styles.additionalPriority, { color: palette.text }]}>
                          {gap.priority}
                        </Text>
                      </View>
                      <Text style={styles.additionalItemDetails}>{gap.details}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  eyebrow: {
    ...theme.typography.eyebrow,
    color: theme.colors.accent,
  },
  badge: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 5,
  },
  badgeText: {
    ...theme.typography.badge,
  },
  emptyBox: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.lg,
    gap: 4,
  },
  emptyTitle: {
    ...theme.typography.cardTitle,
    color: theme.colors.textPrimary,
  },
  emptyBody: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  primaryCallout: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: theme.spacing.md,
    gap: 6,
  },
  primaryTitle: {
    ...theme.typography.cardTitle,
    color: theme.colors.textPrimary,
  },
  primaryDetails: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  additionalSection: {
    gap: theme.spacing.sm,
  },
  additionalHeading: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  additionalList: {
    gap: theme.spacing.sm,
  },
  additionalItem: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderLeftWidth: 3,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: 4,
  },
  additionalItemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  additionalItemTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.textPrimary,
    flexShrink: 1,
  },
  additionalPriority: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  additionalItemDetails: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
});
