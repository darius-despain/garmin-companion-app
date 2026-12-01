import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ActivityCategory, ActivityRecord } from "../../types/garmin";
import {
  filterActivitiesBySport,
  formatPaceMinPerKm,
  type SportFilter,
} from "../dashboardModel";
import { theme } from "../theme";

interface RecentActivitiesCardProps {
  activities: ActivityRecord[];
  sportCounts: Record<SportFilter, number>;
  selectedSport: SportFilter;
  onSelectSport: (filter: SportFilter) => void;
  hasAnyData: boolean;
  maxItems?: number;
  onViewAll?: () => void;
}

const SPORT_BADGE_MAP: Record<
  ActivityCategory,
  { label: string; color: string; surface: string; border: string }
> = {
  road_run: {
    label: "Road Run",
    color: theme.colors.accent,
    surface: theme.colors.accentSurface,
    border: theme.colors.accentBorder,
  },
  trail_run: {
    label: "Trail Run",
    color: theme.colors.push.text,
    surface: theme.colors.push.surface,
    border: theme.colors.push.border,
  },
  strength: {
    label: "Strength",
    color: theme.colors.cruise.text,
    surface: theme.colors.cruise.surface,
    border: theme.colors.cruise.border,
  },
  other: {
    label: "Other",
    color: theme.colors.neutral.text,
    surface: theme.colors.neutral.surface,
    border: theme.colors.neutral.border,
  },
};

export function RecentActivitiesCard({
  activities,
  sportCounts,
  selectedSport,
  onSelectSport,
  hasAnyData,
  maxItems,
  onViewAll,
}: RecentActivitiesCardProps) {
  const chips: Array<{ key: SportFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: sportCounts.all },
    { key: "road_run", label: "Road", count: sportCounts.road_run },
    { key: "trail_run", label: "Trail", count: sportCounts.trail_run },
    { key: "strength", label: "Strength", count: sportCounts.strength },
  ];
  if (sportCounts.other > 0 || selectedSport === "other") {
    chips.push({ key: "other", label: "Other", count: sportCounts.other });
  }

  const filtered = filterActivitiesBySport(activities, selectedSport);
  const visible = maxItems !== undefined ? filtered.slice(0, maxItems) : filtered;
  const showViewAll =
    maxItems !== undefined && onViewAll !== undefined && filtered.length > maxItems;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={styles.eyebrow}>RECENT ACTIVITIES</Text>
          <Text style={styles.subtitle}>
            {filtered.length} {filtered.length === 1 ? "workout" : "workouts"}
          </Text>
        </View>
        {showViewAll ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View all ${filtered.length} activities`}
            onPress={onViewAll}
            style={({ pressed }) => [styles.viewAllButton, pressed && styles.pressed]}
          >
            <Text style={styles.viewAllText}>View all ({filtered.length})</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.chipsRow}>
        {chips.map((chip) => {
          const selected = selectedSport === chip.key;
          return (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Filter ${chip.label} (${chip.count})`}
              onPress={() => onSelectSport(chip.key)}
              style={({ pressed }) => [
                styles.chip,
                selected && styles.chipSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {chip.label} ({chip.count})
              </Text>
            </Pressable>
          );
        })}
      </View>

      {visible.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            {hasAnyData
              ? "No activities match the selected sport filter."
              : "No synced activities yet. Enable Sample Data or sync your Garmin account."}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {visible.map((act) => {
            const sportMeta = SPORT_BADGE_MAP[act.category] ?? SPORT_BADGE_MAP.other;
            const isRun = act.category === "road_run" || act.category === "trail_run";
            const pace = isRun
              ? formatPaceMinPerKm(act.distanceKm, act.durationMinutes)
              : null;

            const metrics: string[] = [];
            if (act.distanceKm !== null && act.distanceKm > 0) {
              metrics.push(`${act.distanceKm.toFixed(2)} km`);
            }
            if (act.durationMinutes !== null && act.durationMinutes > 0) {
              metrics.push(`${Math.round(act.durationMinutes)} min`);
            }
            if (pace) {
              metrics.push(pace);
            }
            if (act.avgHr !== null && act.avgHr > 0) {
              metrics.push(`${Math.round(act.avgHr)} bpm`);
            }
            if (act.elevationGainM !== null && act.elevationGainM > 0) {
              metrics.push(`+${Math.round(act.elevationGainM)} m`);
            }

            return (
              <View key={act.garminId} style={styles.activityRow}>
                <View style={styles.activityTop}>
                  <View style={styles.activityTitleWrap}>
                    <View
                      style={[
                        styles.sportBadge,
                        {
                          backgroundColor: sportMeta.surface,
                          borderColor: sportMeta.border,
                        },
                      ]}
                    >
                      <Text style={[styles.sportBadgeText, { color: sportMeta.color }]}>
                        {sportMeta.label}
                      </Text>
                    </View>
                    <Text style={styles.activityTitle} numberOfLines={1}>
                      {act.name || act.activityType}
                    </Text>
                  </View>
                  <Text style={styles.activityDate}>{act.date}</Text>
                </View>

                {metrics.length > 0 ? (
                  <View style={styles.metricsRow}>
                    {metrics.map((metric, idx) => (
                      <View key={`${act.garminId}-m-${idx}`} style={styles.metricPill}>
                        <Text style={styles.metricPillText}>{metric}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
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
  headerLeft: {
    gap: 2,
  },
  eyebrow: {
    ...theme.typography.eyebrow,
    color: theme.colors.accent,
  },
  subtitle: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  viewAllButton: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accentSurface,
    borderWidth: 1,
    borderColor: theme.colors.accentBorder,
    justifyContent: "center",
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.accent,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  chip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    backgroundColor: theme.colors.cardElevated,
    justifyContent: "center",
  },
  chipSelected: {
    backgroundColor: theme.colors.accentSurface,
    borderColor: theme.colors.accent,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.textSecondary,
  },
  chipTextSelected: {
    color: theme.colors.accent,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.82,
  },
  emptyBox: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.lg,
  },
  emptyText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  list: {
    gap: theme.spacing.sm,
  },
  activityRow: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  activityTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  activityTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  sportBadge: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sportBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.colors.textPrimary,
    flexShrink: 1,
  },
  activityDate: {
    fontSize: 12,
    color: theme.colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  metricsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  },
  metricPill: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metricPillText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
});
