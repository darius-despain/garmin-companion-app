/**
 * Pure dashboard view-model & selectors (GAR-011).
 *
 * Strictly free of react-native imports so Vitest runs it in Node.
 */

import {
  analyzeConditioningTrend,
  calculateReadinessBudget,
  diagnoseGaps,
  formatConditioningTrend,
  type ConditioningTrend,
  type GapAnalysis,
  type ReadinessResult,
} from "../analytics/analytics";
import type { SampleDatasetBundle } from "../data/sampleData";
import { addDaysIso, parseIsoDateUtc } from "../services/garminPersonalApi";
import type {
  ActivityCategory,
  ActivityRecord,
  AnalyticsActivity,
  AnalyticsDataset,
  DailyMetricRecord,
  SyncCoverage,
  SyncMetadata,
} from "../types/garmin";

export type SportFilter = "all" | "road_run" | "trail_run" | "strength" | "other";
export type DataMode = "sample" | "live";

export interface BiomarkerPoint {
  date: string;
  shortLabel: string;
  value: number | null;
  baseline?: number | null;
}

export interface ReadinessGuidance {
  badgeLabel: string;
  headline: string;
  summary: string;
  tone: "push" | "cruise" | "recover" | "unavailable";
}

export interface DashboardSnapshot {
  mode: DataMode;
  anchorDate: string;
  hasAnyData: boolean;
  isStale: boolean;
  latestDailyDate: string | null;
  latestDaily: DailyMetricRecord | null;
  readiness: ReadinessResult;
  readinessGuidance: ReadinessGuidance;
  trend: ConditioningTrend;
  trendFormatted: string;
  trendInterpretation: string;
  gaps: GapAnalysis;
  hrvSeries: BiomarkerPoint[];
  rhrSeries: BiomarkerPoint[];
  sortedActivities: ActivityRecord[];
  sportCounts: Record<SportFilter, number>;
  coverage: SyncCoverage | null;
  syncMetadata: SyncMetadata;
}

export interface BuildDashboardSnapshotInput {
  mode: DataMode;
  anchorDate: string;
  dailyMetrics: DailyMetricRecord[];
  activities: ActivityRecord[];
  dataset?: AnalyticsDataset;
  syncMetadata?: SyncMetadata;
  coverage?: SyncCoverage | null;
  now?: Date;
}

const MISSING_INPUT_LABELS: Record<string, string> = {
  hrv: "HRV",
  rhr: "Resting HR (3+ days)",
  sleep: "Sleep",
};

const MS_PER_DAY = 86_400_000;

function compareAsc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareDesc(a: string, b: string): number {
  return a < b ? 1 : a > b ? -1 : 0;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const fromMs = parseIsoDateUtc(fromIso).getTime();
  const toMs = parseIsoDateUtc(toIso).getTime();
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

function computeCoverageFromRecords(
  requestedStart: string,
  requestedEnd: string,
  dailyMetrics: DailyMetricRecord[],
  activities: ActivityRecord[]
): SyncCoverage {
  const dailyInRange = dailyMetrics.filter((d) => d.date >= requestedStart && d.date <= requestedEnd);
  const actsInRange = activities.filter((a) => a.date >= requestedStart && a.date <= requestedEnd);
  const sportCounts: Record<ActivityCategory, number> = {
    trail_run: 0,
    road_run: 0,
    strength: 0,
    other: 0,
  };
  for (const act of actsInRange) {
    sportCounts[act.category] = (sportCounts[act.category] ?? 0) + 1;
  }

  return {
    requestedStart,
    requestedEnd,
    dailyMetricDays: dailyInRange.length,
    sleepDays: dailyInRange.filter((d) => d.sleepDurationHours !== null).length,
    hrvDays: dailyInRange.filter((d) => d.hrvValue !== null).length,
    rhrDays: dailyInRange.filter((d) => d.restingHr !== null).length,
    stressDays: dailyInRange.filter((d) => d.stress !== null).length,
    bodyBatteryDays: dailyInRange.filter((d) => d.bodyBattery !== null).length,
    activityCount: actsInRange.length,
    sportCounts,
  };
}

export function computeSampleCoverage(bundle: SampleDatasetBundle): SyncCoverage {
  const requestedEnd = bundle.anchorDate;
  const requestedStart =
    bundle.dailyMetrics.length > 0
      ? bundle.dailyMetrics.reduce(
          (min, rec) => (rec.date < min ? rec.date : min),
          bundle.dailyMetrics[0].date
        )
      : addDaysIso(requestedEnd, -27);
  return computeCoverageFromRecords(
    requestedStart,
    requestedEnd,
    bundle.dailyMetrics,
    bundle.activities
  );
}

export function filterActivitiesBySport(
  activities: ActivityRecord[],
  filter: SportFilter
): ActivityRecord[] {
  if (filter === "all") {
    return [...activities];
  }
  return activities.filter((act) => act.category === filter);
}

export function formatPaceMinPerKm(
  distanceKm: number | null,
  durationMinutes: number | null
): string | null {
  if (
    distanceKm === null ||
    durationMinutes === null ||
    !Number.isFinite(distanceKm) ||
    !Number.isFinite(durationMinutes) ||
    distanceKm <= 0 ||
    durationMinutes <= 0
  ) {
    return null;
  }
  const paceMin = durationMinutes / distanceKm;
  const totalSeconds = Math.round(paceMin * 60);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")} /km`;
}

export function formatRelativeSyncTime(iso: string | null, now: Date = new Date()): string {
  if (!iso) {
    return "Never synced";
  }
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) {
    return "Unknown";
  }
  const diffMs = now.getTime() - ts;
  if (diffMs < 60_000) {
    return "Just now";
  }
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) {
    return `${diffMins}m ago`;
  }
  const diffHours = Math.floor(diffMs / 3_600_000);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffMs / MS_PER_DAY);
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return iso.slice(0, 10);
}

export function getReadinessGuidance(
  readiness: ReadinessResult,
  hasAnyData: boolean
): ReadinessGuidance {
  if (!hasAnyData) {
    return {
      badgeLabel: "NO DATA",
      headline: "No synced wellness data yet",
      summary:
        "Enable Sample Data to explore the dashboard or add your Garmin Personal API key in Sync & Settings.",
      tone: "unavailable",
    };
  }

  if (!readiness.available) {
    const missingLabels = readiness.missing_inputs
      .map((key) => MISSING_INPUT_LABELS[key] ?? key)
      .join(", ");
    const resolvedMissing = missingLabels || "required recovery markers";
    return {
      badgeLabel: "UNAVAILABLE",
      headline: "Readiness unavailable",
      summary: `Missing required inputs for ${resolvedMissing}. Partial metrics are shown below without a composite score.`,
      tone: "unavailable",
    };
  }

  if (readiness.status === "PUSH") {
    return {
      badgeLabel: "PUSH",
      headline: "Primed for high-output training",
      summary:
        "HRV, resting heart rate, and sleep support quality intervals, tempo work, or demanding trail volume today.",
      tone: "push",
    };
  }

  if (readiness.status === "CRUISE") {
    return {
      badgeLabel: "CRUISE",
      headline: "Steady aerobic training day",
      summary:
        "Recovery markers are balanced. Favor controlled Zone 2 mileage, technique, or moderate strength work.",
      tone: "cruise",
    };
  }

  return {
    badgeLabel: "RECOVER",
    headline: "Prioritize recovery and rest",
    summary:
      "Recovery markers indicate accumulated fatigue. Stick to easy mobility, walking, or a full rest day.",
    tone: "recover",
  };
}

export function getTrendInterpretation(direction: ConditioningTrend["direction"]): string {
  if (direction === "Improving") {
    return "Your running efficiency is improving - you're getting faster for the same effort!";
  }
  if (direction === "Slumping") {
    return "Your running efficiency is declining - consider easier recovery days";
  }
  if (direction === "Holding") {
    return "Your running efficiency is stable - maintain current training";
  }
  return "Insufficient run data for trend analysis";
}

export function buildAnalyticsDatasetFromRecords(
  dailyMetrics: DailyMetricRecord[],
  activities: ActivityRecord[]
): AnalyticsDataset {
  const dataset: AnalyticsDataset = {
    sleep: {},
    hrv: {},
    rhr: {},
    stress: {},
    body_battery: {},
    activities: {
      trail: [],
      road: [],
      strength: [],
      other: [],
      all: [],
    },
  };

  for (const d of dailyMetrics) {
    if (d.sleepDurationHours !== null || d.sleepScore !== null) {
      dataset.sleep[d.date] = {
        date: d.date,
        sleep_duration_hours: d.sleepDurationHours,
        sleep_score: d.sleepScore,
      };
    }
    if (d.hrvValue !== null || d.hrvBaseline !== null) {
      dataset.hrv[d.date] = {
        date: d.date,
        hrv_value: d.hrvValue,
        hrv_baseline: d.hrvBaseline,
        hrv_status: d.hrvStatus,
      };
    }
    if (d.restingHr !== null) {
      dataset.rhr[d.date] = {
        date: d.date,
        resting_hr: d.restingHr,
      };
    }
    if (d.stress !== null) {
      dataset.stress[d.date] = {
        date: d.date,
        stress: d.stress,
        body_battery: d.bodyBattery,
      };
    }
    if (d.bodyBattery !== null) {
      dataset.body_battery[d.date] = {
        date: d.date,
        body_battery: d.bodyBattery,
      };
    }
  }

  for (const act of activities) {
    const mapped: AnalyticsActivity = {
      id: act.garminId,
      type: act.activityType,
      category: act.category,
      name: act.name,
      date: act.date,
      distance_km: act.distanceKm,
      duration_minutes: act.durationMinutes,
      avg_hr: act.avgHr,
      max_hr: act.maxHr,
      elevation_gain: act.elevationGainM,
    };
    dataset.activities.all!.push(mapped);
    if (act.category === "trail_run") {
      dataset.activities.trail.push(mapped);
    } else if (act.category === "road_run") {
      dataset.activities.road.push(mapped);
    } else if (act.category === "strength") {
      dataset.activities.strength!.push(mapped);
    } else {
      dataset.activities.other!.push(mapped);
    }
  }

  return dataset;
}

export function buildDashboardSnapshot(input: BuildDashboardSnapshotInput): DashboardSnapshot {
  const { mode, anchorDate } = input;
  const now = input.now ?? new Date();

  const sortedDaily = [...input.dailyMetrics].sort((a, b) => compareAsc(a.date, b.date));
  const sortedActivities = [...input.activities].sort(
    (a, b) => compareDesc(a.date, b.date) || compareDesc(a.garminId, b.garminId)
  );

  const hasAnyData = sortedDaily.length > 0 || sortedActivities.length > 0;
  const latestByDate = sortedDaily.length > 0 ? sortedDaily[sortedDaily.length - 1] : null;
  const latestDailyDate = latestByDate?.date ?? null;
  const anchorMetric = sortedDaily.find((d) => d.date === anchorDate) ?? null;
  const latestDaily = anchorMetric ?? latestByDate;

  const isStale =
    mode === "live" &&
    hasAnyData &&
    latestDailyDate !== null &&
    daysBetweenIso(latestDailyDate, anchorDate) >= 2;

  const dataset =
    input.dataset ?? buildAnalyticsDatasetFromRecords(sortedDaily, sortedActivities);

  const readiness = calculateReadinessBudget(dataset, anchorDate);
  const readinessGuidance = getReadinessGuidance(readiness, hasAnyData);
  const trend = analyzeConditioningTrend(dataset);
  const trendFormatted = formatConditioningTrend(trend);
  const trendInterpretation = getTrendInterpretation(trend.direction);
  const gaps = diagnoseGaps(dataset, now);

  const hrvSeries: BiomarkerPoint[] = [];
  const rhrSeries: BiomarkerPoint[] = [];
  if (hasAnyData) {
    const dailyByDate = new Map<string, DailyMetricRecord>();
    for (const rec of sortedDaily) {
      dailyByDate.set(rec.date, rec);
    }
    const seriesEnd =
      latestDailyDate !== null && latestDailyDate > anchorDate ? latestDailyDate : anchorDate;
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = addDaysIso(seriesEnd, -offset);
      const rec = dailyByDate.get(date);
      const shortLabel = date.slice(5);
      hrvSeries.push({
        date,
        shortLabel,
        value: rec?.hrvValue ?? null,
        baseline: rec?.hrvBaseline ?? null,
      });
      rhrSeries.push({
        date,
        shortLabel,
        value: rec?.restingHr ?? null,
      });
    }
  }

  const sportCounts: Record<SportFilter, number> = {
    all: sortedActivities.length,
    road_run: 0,
    trail_run: 0,
    strength: 0,
    other: 0,
  };
  for (const act of sortedActivities) {
    sportCounts[act.category] = (sportCounts[act.category] ?? 0) + 1;
  }

  const defaultSyncMetadata: SyncMetadata = input.syncMetadata ?? {
    lastSyncAt: null,
    lastSuccessfulSyncAt: null,
    requestedStart: null,
    requestedEnd: null,
    coverage: null,
    warnings: [],
  };

  let resolvedCoverage: SyncCoverage | null =
    input.coverage !== undefined ? input.coverage : (defaultSyncMetadata.coverage ?? null);
  if (resolvedCoverage === null && mode === "sample" && hasAnyData) {
    const sampleStart =
      sortedDaily.length > 0 ? sortedDaily[0].date : addDaysIso(anchorDate, -27);
    resolvedCoverage = computeCoverageFromRecords(
      sampleStart,
      anchorDate,
      sortedDaily,
      sortedActivities
    );
  }

  return {
    mode,
    anchorDate,
    hasAnyData,
    isStale,
    latestDailyDate,
    latestDaily,
    readiness,
    readinessGuidance,
    trend,
    trendFormatted,
    trendInterpretation,
    gaps,
    hrvSeries,
    rhrSeries,
    sortedActivities,
    sportCounts,
    coverage: resolvedCoverage,
    syncMetadata: defaultSyncMetadata,
  };
}
