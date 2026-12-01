import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { DashboardSnapshot } from "../dashboardModel";
import { getTonePalette, theme } from "../theme";

interface ReadinessCardProps {
  snapshot: DashboardSnapshot;
  onEnableSampleData: () => void;
  onOpenSyncSettings: () => void;
}

interface ComponentRowModel {
  key: string;
  label: string;
  weightLabel: string;
  rawText: string;
  scoreText: string;
  fillPercent: number;
  available: boolean;
}

export function ReadinessCard({
  snapshot,
  onEnableSampleData,
  onOpenSyncSettings,
}: ReadinessCardProps) {
  const { readiness, readinessGuidance, hasAnyData, anchorDate, latestDaily } = snapshot;
  const tonePalette = getTonePalette(readinessGuidance.tone);
  const anchorDaily = latestDaily?.date === anchorDate ? latestDaily : null;

  const rows: ComponentRowModel[] = [
    (() => {
      const available = !readiness.missing_inputs.includes("hrv");
      const rawText =
        anchorDaily?.hrvValue !== null && anchorDaily?.hrvValue !== undefined
          ? anchorDaily.hrvBaseline !== null && anchorDaily.hrvBaseline !== undefined
            ? `${Math.round(anchorDaily.hrvValue)} ms vs ${Math.round(anchorDaily.hrvBaseline)} ms`
            : `${Math.round(anchorDaily.hrvValue)} ms`
          : "Missing";
      return {
        key: "hrv",
        label: "HRV",
        weightLabel: "40%",
        rawText,
        scoreText: available
          ? `${readiness.breakdown.hrv.score.toFixed(1)} · +${readiness.breakdown.hrv.weighted.toFixed(1)} pts`
          : "Missing",
        fillPercent: available ? readiness.breakdown.hrv.score : 0,
        available,
      };
    })(),
    (() => {
      const available = !readiness.missing_inputs.includes("rhr");
      const hasDailyRhr =
        anchorDaily?.restingHr !== null && anchorDaily?.restingHr !== undefined;
      const rawText = hasDailyRhr ? `${Math.round(anchorDaily.restingHr!)} bpm` : "Missing";
      return {
        key: "rhr",
        label: "Resting HR",
        weightLabel: "30%",
        rawText,
        scoreText: available
          ? `${readiness.breakdown.rhr.score.toFixed(1)} · +${readiness.breakdown.rhr.weighted.toFixed(1)} pts`
          : hasDailyRhr
            ? "Need 3+ days"
            : "Missing",
        fillPercent: available ? readiness.breakdown.rhr.score : 0,
        available,
      };
    })(),
    (() => {
      const available = !readiness.missing_inputs.includes("sleep");
      const rawText =
        anchorDaily?.sleepDurationHours !== null &&
        anchorDaily?.sleepDurationHours !== undefined
          ? `${anchorDaily.sleepDurationHours.toFixed(1)} h`
          : "Missing";
      return {
        key: "sleep",
        label: "Sleep",
        weightLabel: "30%",
        rawText,
        scoreText: available
          ? `${readiness.breakdown.sleep.score.toFixed(1)} · +${readiness.breakdown.sleep.weighted.toFixed(1)} pts`
          : "Missing",
        fillPercent: available ? readiness.breakdown.sleep.score : 0,
        available,
      };
    })(),
  ];

  const contextMetrics = [
    {
      label: "Sleep Score",
      value:
        latestDaily?.sleepScore !== null && latestDaily?.sleepScore !== undefined
          ? `${Math.round(latestDaily.sleepScore)}`
          : "—",
    },
    {
      label: "Stress",
      value:
        latestDaily?.stress !== null && latestDaily?.stress !== undefined
          ? `${Math.round(latestDaily.stress)}`
          : "—",
    },
    {
      label: "Body Battery",
      value:
        latestDaily?.bodyBattery !== null && latestDaily?.bodyBattery !== undefined
          ? `${Math.round(latestDaily.bodyBattery)}`
          : "—",
    },
  ];

  const markerLeftPct = Math.max(0, Math.min(100, readiness.score));

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerMeta}>
          <Text style={styles.eyebrow}>DAILY READINESS</Text>
          <Text style={styles.dateSubtitle}>Target day: {anchorDate}</Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: tonePalette.surface, borderColor: tonePalette.border },
          ]}
        >
          <Text style={[styles.badgeText, { color: tonePalette.text }]}>
            {readinessGuidance.badgeLabel}
          </Text>
        </View>
      </View>

      {!hasAnyData ? (
        <View style={styles.emptyBox}>
          <Text style={styles.guidanceHeadline}>{readinessGuidance.headline}</Text>
          <Text style={styles.guidanceSummary}>{readinessGuidance.summary}</Text>
          <View style={styles.ctaRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enable Sample Data"
              onPress={onEnableSampleData}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}
            >
              <Text style={styles.primaryButtonText}>Enable Sample Data</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Sync and Settings"
              onPress={onOpenSyncSettings}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
            >
              <Text style={styles.secondaryButtonText}>Open Sync & Settings</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.heroRow}>
            <View style={styles.scoreWrap}>
              <Text
                style={[
                  styles.heroScore,
                  { color: readiness.available ? tonePalette.text : theme.colors.textMuted },
                ]}
              >
                {readiness.available ? readiness.score.toFixed(1) : "—"}
              </Text>
              <Text style={styles.heroUnit}>/ 100</Text>
            </View>
            <View style={styles.guidanceWrap}>
              <Text style={styles.guidanceHeadline}>{readinessGuidance.headline}</Text>
              <Text style={styles.guidanceSummary}>{readinessGuidance.summary}</Text>
            </View>
          </View>

          <View style={styles.segmentSection}>
            <View style={styles.segmentTrackContainer}>
              <View style={styles.segmentTrack}>
                <View
                  style={[
                    styles.segment,
                    styles.segmentLeft,
                    { flex: 45, backgroundColor: theme.colors.recover.solid },
                  ]}
                />
                <View
                  style={[
                    styles.segment,
                    { flex: 30, backgroundColor: theme.colors.cruise.solid },
                  ]}
                />
                <View
                  style={[
                    styles.segment,
                    styles.segmentRight,
                    { flex: 25, backgroundColor: theme.colors.push.solid },
                  ]}
                />
              </View>
              {readiness.available ? (
                <View
                  style={[styles.markerWrap, { left: `${markerLeftPct}%` }]}
                  accessibilityLabel={`Readiness marker at ${readiness.score.toFixed(1)}`}
                >
                  <View style={styles.markerDot} />
                </View>
              ) : null}
            </View>
            <View style={styles.segmentLabelsRow}>
              <Text style={styles.segmentLabelText}>0 · Recover</Text>
              <Text style={styles.segmentLabelText}>45 · Cruise</Text>
              <Text style={styles.segmentLabelText}>75 · Push · 100</Text>
            </View>
          </View>

          <View style={styles.breakdownList}>
            {rows.map((row) => {
              const barColor = row.available ? tonePalette.solid : theme.colors.borderSubtle;
              return (
                <View key={row.key} style={styles.breakdownRow}>
                  <View style={styles.breakdownTop}>
                    <View style={styles.breakdownTitleGroup}>
                      <Text style={styles.breakdownLabel}>{row.label}</Text>
                      <Text style={styles.breakdownWeight}>({row.weightLabel})</Text>
                      <Text style={styles.breakdownRaw}>{row.rawText}</Text>
                    </View>
                    <Text
                      style={[
                        styles.breakdownScore,
                        !row.available && styles.breakdownScoreMissing,
                      ]}
                    >
                      {row.scoreText}
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.max(0, Math.min(100, row.fillPercent))}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.contextSection}>
            <View style={styles.contextHeaderRow}>
              <Text style={styles.contextSectionLabel}>
                {latestDaily && latestDaily.date !== anchorDate
                  ? `Latest Daily Context (${latestDaily.date})`
                  : "Yesterday Context"}
              </Text>
            </View>
            <View style={styles.contextGrid}>
              {contextMetrics.map((item) => (
                <View key={item.label} style={styles.contextItem}>
                  <Text style={styles.contextLabel}>{item.label}</Text>
                  <Text style={styles.contextValue}>{item.value}</Text>
                </View>
              ))}
            </View>
          </View>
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
    alignItems: "flex-start",
    gap: theme.spacing.sm,
  },
  headerMeta: {
    flexShrink: 1,
    gap: 2,
  },
  eyebrow: {
    ...theme.typography.eyebrow,
    color: theme.colors.accent,
  },
  dateSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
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
    gap: theme.spacing.sm,
  },
  ctaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  primaryButton: {
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  primaryButtonText: {
    color: theme.colors.accentButtonText,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButton: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryButtonText: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  buttonPressed: {
    opacity: 0.85,
  },
  heroRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing.lg,
  },
  scoreWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  heroScore: {
    ...theme.typography.metricHero,
  },
  heroUnit: {
    fontSize: 15,
    fontWeight: "600",
    color: theme.colors.textMuted,
  },
  guidanceWrap: {
    flex: 1,
    minWidth: 200,
    gap: 3,
  },
  guidanceHeadline: {
    ...theme.typography.cardTitle,
    color: theme.colors.textPrimary,
  },
  guidanceSummary: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  segmentSection: {
    gap: 6,
  },
  segmentTrackContainer: {
    position: "relative",
    justifyContent: "center",
    paddingVertical: 4,
  },
  segmentTrack: {
    flexDirection: "row",
    height: 10,
    borderRadius: theme.radius.pill,
    overflow: "hidden",
    gap: 2,
  },
  segment: {
    height: "100%",
    opacity: 0.85,
  },
  segmentLeft: {
    borderTopLeftRadius: theme.radius.pill,
    borderBottomLeftRadius: theme.radius.pill,
  },
  segmentRight: {
    borderTopRightRadius: theme.radius.pill,
    borderBottomRightRadius: theme.radius.pill,
  },
  markerWrap: {
    position: "absolute",
    top: 1,
    marginLeft: -8,
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  markerDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: theme.colors.textPrimary,
    borderWidth: 3,
    borderColor: theme.colors.bg,
  },
  segmentLabelsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  segmentLabelText: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  breakdownList: {
    gap: theme.spacing.md,
  },
  breakdownRow: {
    gap: 6,
  },
  breakdownTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  },
  breakdownTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    flexShrink: 1,
  },
  breakdownLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  breakdownWeight: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  breakdownRaw: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  breakdownScore: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  breakdownScoreMissing: {
    color: theme.colors.textMuted,
    fontWeight: "500",
  },
  progressTrack: {
    height: 6,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.cardElevated,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: theme.radius.pill,
  },
  contextSection: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  contextHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  contextSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  contextGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  contextItem: {
    flex: 1,
    minWidth: 92,
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: 2,
  },
  contextLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  contextValue: {
    ...theme.typography.metricValue,
    color: theme.colors.textPrimary,
  },
});
