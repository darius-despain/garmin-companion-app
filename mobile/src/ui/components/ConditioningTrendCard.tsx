import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { ConditioningTrend } from "../../analytics/analytics";
import type { BiomarkerPoint, DashboardSnapshot } from "../dashboardModel";
import { getTonePalette, theme, type SemanticTone } from "../theme";

interface ConditioningTrendCardProps {
  snapshot: DashboardSnapshot;
  isWide: boolean;
}

function getTrendTone(direction: ConditioningTrend["direction"]): SemanticTone {
  if (direction === "Improving") return "push";
  if (direction === "Slumping") return "recover";
  if (direction === "Holding") return "cruise";
  return "neutral";
}

interface SparklinePanelProps {
  title: string;
  unit: string;
  series: BiomarkerPoint[];
  emptyText: string;
  barColor: string;
}

function SparklinePanel({ title, unit, series, emptyText, barColor }: SparklinePanelProps) {
  const numericValues = series
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  let summaryText = emptyText;
  if (numericValues.length > 0) {
    const latest = numericValues[numericValues.length - 1];
    const avg = numericValues.reduce((acc, v) => acc + v, 0) / numericValues.length;
    summaryText = `${Math.round(latest)} ${unit} · 7d avg ${Math.round(avg)} ${unit}`;
  }

  const minVal = numericValues.length > 0 ? Math.min(...numericValues) : 0;
  const maxVal = numericValues.length > 0 ? Math.max(...numericValues) : 1;
  const span = maxVal - minVal;

  return (
    <View style={styles.sparkPanel}>
      <View style={styles.sparkHeader}>
        <Text style={styles.sparkTitle}>{title}</Text>
        <Text style={styles.sparkSummary}>{summaryText}</Text>
      </View>

      {numericValues.length === 0 ? (
        <View style={styles.sparkEmptyBox}>
          <Text style={styles.sparkEmptyText}>{emptyText}</Text>
        </View>
      ) : (
        <View style={styles.sparkBarsRow}>
          {series.map((point) => {
            const hasVal = point.value !== null && Number.isFinite(point.value);
            const heightPct = hasVal
              ? span <= 0.001
                ? 64
                : 28 + ((point.value! - minVal) / span) * 68
              : 0;
            return (
              <View key={point.date} style={styles.sparkBarColumn}>
                <Text style={styles.sparkValueLabel}>
                  {hasVal ? Math.round(point.value!) : "—"}
                </Text>
                <View style={styles.sparkBarTrack}>
                  {hasVal ? (
                    <View
                      style={[
                        styles.sparkBarFill,
                        {
                          height: `${Math.round(heightPct)}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  ) : (
                    <View style={styles.sparkBarPlaceholder} />
                  )}
                </View>
                <Text style={styles.sparkDateLabel}>{point.shortLabel}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

export function ConditioningTrendCard({ snapshot, isWide }: ConditioningTrendCardProps) {
  const { trend, trendInterpretation, hrvSeries, rhrSeries } = snapshot;
  const tonePalette = getTonePalette(getTrendTone(trend.direction));
  const hasRuns = trend.runs_analyzed > 0;
  const changeSign = trend.efficiency_change_pct >= 0 ? "+" : "";

  const stats = [
    {
      label: "Current Efficiency",
      value: hasRuns ? trend.aerobic_efficiency_current.toFixed(4) : "—",
    },
    {
      label: "Baseline Efficiency",
      value:
        hasRuns && trend.aerobic_efficiency_baseline > 0
          ? trend.aerobic_efficiency_baseline.toFixed(4)
          : "—",
    },
    {
      label: "% Change",
      value: hasRuns ? `${changeSign}${trend.efficiency_change_pct.toFixed(1)}%` : "—",
    },
    {
      label: "Runs Analyzed",
      value: `${trend.runs_analyzed}`,
    },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerMeta}>
          <Text style={styles.eyebrow}>CONDITIONING & BIOMARKERS</Text>
          <Text style={styles.helperCaption}>
            Lower efficiency index = faster pace at lower relative HR
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: tonePalette.surface, borderColor: tonePalette.border },
          ]}
        >
          <Text style={[styles.badgeText, { color: tonePalette.text }]}>{trend.direction}</Text>
        </View>
      </View>

      <View style={styles.statsGrid}>
        {stats.map((stat) => (
          <View key={stat.label} style={styles.statBox}>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <Text style={styles.statValue}>{stat.value}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.interpretationBox, { borderLeftColor: tonePalette.solid }]}>
        <Text style={styles.interpretationText}>{trendInterpretation}</Text>
      </View>

      <View style={[styles.sparkContainer, isWide ? styles.sparkRow : styles.sparkColumn]}>
        <SparklinePanel
          title="HRV Trend (7-day)"
          unit="ms"
          series={hrvSeries}
          emptyText="No HRV data"
          barColor={theme.colors.accent}
        />
        <SparklinePanel
          title="Resting HR (7-day)"
          unit="bpm"
          series={rhrSeries}
          emptyText="No RHR data"
          barColor="#A78BFA"
        />
      </View>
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
  helperCaption: {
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
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  statBox: {
    flex: 1,
    minWidth: 130,
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: 2,
  },
  statLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  statValue: {
    ...theme.typography.metricValue,
    color: theme.colors.textPrimary,
  },
  interpretationBox: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderLeftWidth: 3,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  interpretationText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  sparkContainer: {
    gap: theme.spacing.md,
  },
  sparkRow: {
    flexDirection: "row",
  },
  sparkColumn: {
    flexDirection: "column",
  },
  sparkPanel: {
    flex: 1,
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  sparkHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  },
  sparkTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  sparkSummary: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  sparkEmptyBox: {
    minHeight: 82,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: theme.colors.borderSubtle,
  },
  sparkEmptyText: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  sparkBarsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    paddingTop: 4,
  },
  sparkBarColumn: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  sparkValueLabel: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  sparkBarTrack: {
    width: "100%",
    height: 60,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  sparkBarFill: {
    width: "68%",
    maxWidth: 24,
    minHeight: 8,
    borderRadius: 4,
  },
  sparkBarPlaceholder: {
    width: "68%",
    maxWidth: 24,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: theme.colors.borderSubtle,
    opacity: 0.75,
  },
  sparkDateLabel: {
    fontSize: 10,
    color: theme.colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
});
