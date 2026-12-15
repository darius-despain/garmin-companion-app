import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { createGarminCorsProxy } from "../scripts/garmin-cors-proxy.mjs";
import { buildSampleDataset } from "../src/data/sampleData";
import { GarminPersonalApiClient } from "../src/services/garminPersonalApi";
import { GarminSyncService } from "../src/services/syncService";
import { WebLocalGarminStore, type StorageLike } from "../src/storage/webStore";
import type { ActivityRecord, DailyMetricRecord } from "../src/types/garmin";
import {
  buildDashboardSnapshot,
  computeSampleCoverage,
  filterActivitiesBySport,
  formatPaceMinPerKm,
  formatRelativeSyncTime,
} from "../src/ui/dashboardModel";

function createMemoryStorageLike(options: { throwOnSet?: boolean } = {}): {
  storage: StorageLike;
  map: Map<string, string>;
} {
  const map = new Map<string, string>();
  const storage: StorageLike = {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.throwOnSet) {
        throw new Error("QuotaExceededError");
      }
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
  return { storage, map };
}

describe("WebLocalGarminStore", () => {
  it("supports idempotent upserts, COALESCE partial preservation, descending activity sorting, sport filtering, and check-ins", async () => {
    const { storage, map } = createMemoryStorageLike();
    const store = new WebLocalGarminStore({ storage });
    expect(store.backend).toBe("web-local");
    await store.init();

    await store.upsertDailyMetrics(
      [
        {
          date: "2026-11-22",
          sleepDurationHours: 7.6,
          sleepScore: 84,
          hrvValue: 58,
          hrvBaseline: 54,
          hrvStatus: "BALANCED",
          restingHr: 52,
          stress: 24,
          bodyBattery: 86,
        },
      ],
      "2026-11-23T08:00:00Z"
    );

    // Partial update: incoming null fields must preserve existing non-null values,
    // while valid numeric 0 must overwrite prior value.
    await store.upsertDailyMetrics(
      [
        {
          date: "2026-11-22",
          sleepDurationHours: null,
          sleepScore: null,
          hrvValue: null,
          hrvBaseline: null,
          hrvStatus: null,
          restingHr: 51,
          stress: 0,
          bodyBattery: null,
        },
      ],
      "2026-11-23T09:00:00Z"
    );

    const metrics = await store.getDailyMetrics();
    expect(metrics).toHaveLength(1);
    expect(metrics[0].sleepDurationHours).toBe(7.6);
    expect(metrics[0].sleepScore).toBe(84);
    expect(metrics[0].hrvValue).toBe(58);
    expect(metrics[0].restingHr).toBe(51);
    expect(metrics[0].stress).toBe(0);
    expect(metrics[0].bodyBattery).toBe(86);

    const acts: ActivityRecord[] = [
      {
        garminId: "a1",
        date: "2026-11-20",
        startTimeLocal: "2026-11-20 07:00:00",
        utcOffsetSeconds: -28800,
        activityType: "running",
        category: "road_run",
        name: "Older Road Run",
        distanceKm: 8,
        durationMinutes: 40,
        avgHr: 148,
        maxHr: 168,
        elevationGainM: 40,
      },
      {
        garminId: "a2",
        date: "2026-11-22",
        startTimeLocal: "2026-11-22 08:00:00",
        utcOffsetSeconds: -28800,
        activityType: "trail_running",
        category: "trail_run",
        name: "Ridge Trail",
        distanceKm: 12,
        durationMinutes: 66,
        avgHr: 152,
        maxHr: 175,
        elevationGainM: 420,
      },
      {
        garminId: "a3",
        date: "2026-11-22",
        startTimeLocal: "2026-11-22 17:30:00",
        utcOffsetSeconds: -28800,
        activityType: "strength_training",
        category: "strength",
        name: "Evening Strength",
        distanceKm: null,
        durationMinutes: 45,
        avgHr: 118,
        maxHr: 140,
        elevationGainM: null,
      },
    ];

    // Upsert twice to confirm idempotency
    await store.upsertActivities(acts);
    await store.upsertActivities(acts);

    const allSorted = await store.getActivities();
    expect(allSorted.map((a) => a.garminId)).toEqual(["a3", "a2", "a1"]);

    const trailOnly = await store.getActivities({ category: "trail_run" });
    expect(trailOnly).toHaveLength(1);
    expect(trailOnly[0].garminId).toBe("a2");

    const coverage = await store.computeCoverage("2026-11-20", "2026-11-22");
    expect(coverage.dailyMetricDays).toBe(1);
    expect(coverage.sleepDays).toBe(1);
    expect(coverage.activityCount).toBe(3);
    expect(coverage.sportCounts).toEqual({
      trail_run: 1,
      road_run: 1,
      strength: 1,
      other: 0,
    });

    const dataset = await store.toAnalyticsDataset();
    expect(dataset.sleep["2026-11-22"]?.sleep_duration_hours).toBe(7.6);
    expect(dataset.activities.trail).toHaveLength(1);
    expect(dataset.activities.road).toHaveLength(1);
    expect(dataset.activities.strength).toHaveLength(1);

    const checkInId = await store.saveCheckIn({
      date: "2026-11-23",
      rpe: 5,
      soreness: 2,
      notes: "Fresh legs",
      createdAt: "2026-11-23T10:00:00Z",
    });
    expect(checkInId).toBe(1);
    await store.setMeta("use_sample_data", "false");

    // Persistence round-trip via a fresh store instance reading the same StorageLike
    const rehydrated = new WebLocalGarminStore({ storage });
    await rehydrated.init();
    expect(await rehydrated.getDailyMetrics()).toHaveLength(1);
    expect((await rehydrated.getActivities()).map((a) => a.garminId)).toEqual(["a3", "a2", "a1"]);
    expect(await rehydrated.getMeta("use_sample_data")).toBe("false");
    expect(await rehydrated.getCheckIns()).toHaveLength(1);

    // Ensure no secret/key/token fields exist in serialized cache JSON
    const serialized = map.get("garmin_companion_cache_v1") ?? "";
    expect(serialized).not.toMatch(/apiKey|bearer|access_token/i);
  });

  it("works end-to-end with GarminSyncService and preserves data on partial failures", async () => {
    const { storage } = createMemoryStorageLike();
    const store = new WebLocalGarminStore({ storage });
    await store.init();

    let breakHrv = false;
    const client = new GarminPersonalApiClient({
      apiKeyProvider: async () => "GCDC_FAKE_KEY",
      sleepMs: async () => {},
      maxRetries: 0,
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.endsWith("/token")) {
          return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), {
            status: 200,
          });
        }
        if (u.includes("/activitylist-service/")) {
          return new Response(
            JSON.stringify([
              {
                activityId: 501,
                activityName: "Morning Road Tempo",
                activityType: { typeKey: "running" },
                startTimeLocal: "2026-11-23 06:45:00",
                distance: 10000,
                duration: 2880,
                averageHR: 150,
                elevationGain: 75,
              },
            ]),
            { status: 200 }
          );
        }
        if (u.includes("/sleep-service/")) {
          return new Response(
            JSON.stringify([
              { calendarDate: "2026-11-23", sleepTimeSeconds: 29160, sleepScores: { overall: { value: 91 } } },
            ]),
            { status: 200 }
          );
        }
        if (u.includes("/hrv-service/")) {
          if (breakHrv) return new Response("Upstream unavailable", { status: 503 });
          return new Response(
            JSON.stringify({
              hrvSummaries: [
                {
                  calendarDate: "2026-11-23",
                  lastNightAvg: 59,
                  baseline: { balancedLow: 50, balancedUpper: 58 },
                  status: "BALANCED",
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/v2/dailysummaries")) {
          return new Response(
            JSON.stringify([{ calendarDate: "2026-11-23", restingHeartRate: 51 }]),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      },
    });

    const sync = new GarminSyncService(client, store);
    const first = await sync.syncNow({ todayIso: "2026-11-24" });
    expect(first.ok).toBe(true);
    expect(first.partial).toBe(false);
    expect(first.activitiesUpserted).toBe(1);

    breakHrv = true;
    const second = await sync.syncNow({ todayIso: "2026-11-24" });
    expect(second.ok).toBe(true);
    expect(second.partial).toBe(true);
    expect(second.warnings).toHaveLength(1);

    const rows = await store.getDailyMetrics();
    expect(rows[0].hrvValue).toBe(59);
    expect(rows[0].sleepDurationHours).toBe(8.1);
  });

  it("falls back gracefully to memory mode when storage is null or quota errors occur", async () => {
    const memStore = new WebLocalGarminStore({ storage: null });
    expect(memStore.backend).toBe("memory");
    await memStore.init();
    await memStore.upsertDailyMetrics([
      {
        date: "2026-11-23",
        sleepDurationHours: 7.8,
        sleepScore: 86,
        hrvValue: 56,
        hrvBaseline: 53,
        hrvStatus: "BALANCED",
        restingHr: 52,
        stress: 25,
        bodyBattery: 82,
      },
    ]);
    expect(await memStore.getDailyMetrics()).toHaveLength(1);

    // Quota error on setItem must not crash and must preserve in-memory data
    const { storage: quotaStorage } = createMemoryStorageLike({ throwOnSet: true });
    const quotaStore = new WebLocalGarminStore({ storage: quotaStorage });
    expect(quotaStore.backend).toBe("web-local");
    await quotaStore.init();
    await expect(
      quotaStore.upsertDailyMetrics([
        {
          date: "2026-11-23",
          sleepDurationHours: 8,
          sleepScore: 90,
          hrvValue: 60,
          hrvBaseline: 54,
          hrvStatus: "BALANCED",
          restingHr: 50,
          stress: 20,
          bodyBattery: 90,
        },
      ])
    ).resolves.toBe(1);
    expect(await quotaStore.getDailyMetrics()).toHaveLength(1);
  });

  it("exposes Retry-After header via CORS proxy for 429 responses and safely probes unavailable global localStorage", async () => {
    // 1. Probe globalThis.localStorage when access throws (e.g. private browsing)
    const originalDesc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError: localStorage disabled");
      },
    });
    try {
      const fallbackStore = new WebLocalGarminStore();
      expect(fallbackStore.backend).toBe("memory");
      await fallbackStore.init();
      await fallbackStore.setMeta("use_sample_data", "true");
      expect(await fallbackStore.getMeta("use_sample_data")).toBe("true");
    } finally {
      if (originalDesc) {
        Object.defineProperty(globalThis, "localStorage", originalDesc);
      } else {
        delete (globalThis as { localStorage?: unknown }).localStorage;
      }
    }

    // 2. CORS proxy exposes Retry-After on 429
    const server = createGarminCorsProxy({
      upstreamOrigin: "https://example.test",
      fetchImpl: (async () =>
        new Response("Too Many Requests", {
          status: 429,
          headers: { "Retry-After": "12" },
        })) as typeof fetch,
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/sleep-service/sleep/dailySleepSummariesByDate`, {
        method: "GET",
        headers: { Origin: "http://localhost:8081" },
      });
      expect(res.status).toBe(429);
      expect(res.headers.get("access-control-expose-headers")).toContain("Retry-After");
      expect(res.headers.get("retry-after")).toBe("12");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe("dashboardModel", () => {
  it("computes full Sample Data snapshot with PUSH readiness, Improving trend, 19 newest-first activities, and 7-day sparklines", () => {
    const anchorDate = "2026-11-23";
    const sample = buildSampleDataset(anchorDate);
    const coverage = computeSampleCoverage(sample);

    const snapshot = buildDashboardSnapshot({
      mode: "sample",
      anchorDate,
      dailyMetrics: sample.dailyMetrics,
      activities: sample.activities,
      dataset: sample.dataset,
      coverage,
      now: new Date("2026-11-24T12:00:00Z"),
    });

    expect(snapshot.hasAnyData).toBe(true);
    expect(snapshot.isStale).toBe(false);
    expect(snapshot.readiness.available).toBe(true);
    expect(snapshot.readiness.status).toBe("PUSH");
    expect(snapshot.readinessGuidance.badgeLabel).toBe("PUSH");
    expect(snapshot.trend.direction).toBe("Improving");
    expect(snapshot.sortedActivities).toHaveLength(19);
    expect(snapshot.sortedActivities[0].date).toBe("2026-11-23");
    expect(snapshot.sortedActivities[18].date).toBe("2026-10-28");
    expect(snapshot.sportCounts).toEqual({
      all: 19,
      road_run: 7,
      trail_run: 7,
      strength: 5,
      other: 0,
    });
    expect(snapshot.hrvSeries).toHaveLength(7);
    expect(snapshot.rhrSeries).toHaveLength(7);
    expect(snapshot.hrvSeries.every((p) => p.value !== null)).toBe(true);
    expect(snapshot.rhrSeries.every((p) => p.value !== null)).toBe(true);
    expect(snapshot.hrvSeries[6].date).toBe(anchorDate);
  });

  it("handles empty live dataset honestly without false CRUISE readiness", () => {
    const snapshot = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-23",
      dailyMetrics: [],
      activities: [],
      now: new Date("2026-11-24T12:00:00Z"),
    });

    expect(snapshot.hasAnyData).toBe(false);
    expect(snapshot.isStale).toBe(false);
    expect(snapshot.readiness.available).toBe(false);
    expect(snapshot.readinessGuidance.badgeLabel).toBe("NO DATA");
    expect(snapshot.readinessGuidance.headline).toBe("No synced wellness data yet");
    expect(snapshot.hrvSeries).toEqual([]);
    expect(snapshot.rhrSeries).toEqual([]);
    expect(snapshot.sortedActivities).toEqual([]);
  });

  it("surfaces unavailable readiness for partial sleep-only dataset while preserving daily context and biomarker series with 0 runs", () => {
    const sleepOnly: DailyMetricRecord[] = [
      {
        date: "2026-11-23",
        sleepDurationHours: 7.9,
        sleepScore: 88,
        hrvValue: null,
        hrvBaseline: null,
        hrvStatus: null,
        restingHr: null,
        stress: 26,
        bodyBattery: 81,
      },
    ];

    const sleepSnapshot = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-23",
      dailyMetrics: sleepOnly,
      activities: [],
      now: new Date("2026-11-24T12:00:00Z"),
    });

    expect(sleepSnapshot.hasAnyData).toBe(true);
    expect(sleepSnapshot.readiness.available).toBe(false);
    expect(sleepSnapshot.readiness.missing_inputs).toEqual(["hrv", "rhr"]);
    expect(sleepSnapshot.readinessGuidance.badgeLabel).toBe("UNAVAILABLE");
    expect(sleepSnapshot.readinessGuidance.headline).toBe("Readiness unavailable");
    expect(sleepSnapshot.trend.direction).toBe("No Data");
    expect(sleepSnapshot.trend.runs_analyzed).toBe(0);
    expect(sleepSnapshot.latestDaily?.sleepDurationHours).toBe(7.9);
    expect(sleepSnapshot.latestDaily?.bodyBattery).toBe(81);

    // Biomarker series still populates when HRV/RHR exist even with 0 runs
    const hrvRhrZeroRuns: DailyMetricRecord[] = [
      {
        date: "2026-11-21",
        sleepDurationHours: 7.5,
        sleepScore: 80,
        hrvValue: 55,
        hrvBaseline: 53,
        hrvStatus: "BALANCED",
        restingHr: 52,
        stress: 25,
        bodyBattery: 78,
      },
      {
        date: "2026-11-23",
        sleepDurationHours: 8.0,
        sleepScore: 87,
        hrvValue: 59,
        hrvBaseline: 53,
        hrvStatus: "BALANCED",
        restingHr: 51,
        stress: 22,
        bodyBattery: 85,
      },
    ];

    const bioSnapshot = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-23",
      dailyMetrics: hrvRhrZeroRuns,
      activities: [],
      now: new Date("2026-11-24T12:00:00Z"),
    });
    expect(bioSnapshot.trend.runs_analyzed).toBe(0);
    expect(bioSnapshot.hrvSeries).toHaveLength(7);
    expect(bioSnapshot.hrvSeries.find((p) => p.date === "2026-11-21")?.value).toBe(55);
    expect(bioSnapshot.hrvSeries.find((p) => p.date === "2026-11-22")?.value).toBeNull();
    expect(bioSnapshot.hrvSeries.find((p) => p.date === "2026-11-23")?.value).toBe(59);
    expect(bioSnapshot.rhrSeries.find((p) => p.date === "2026-11-23")?.value).toBe(51);
  });

  it("flags live dataset as stale when latestDailyDate is >= 2 days older than anchorDate", () => {
    const staleMetrics: DailyMetricRecord[] = [
      {
        date: "2026-11-21",
        sleepDurationHours: 8.0,
        sleepScore: 85,
        hrvValue: 57,
        hrvBaseline: 54,
        hrvStatus: "BALANCED",
        restingHr: 52,
        stress: 24,
        bodyBattery: 80,
      },
    ];

    const staleSnap = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-23",
      dailyMetrics: staleMetrics,
      activities: [],
    });
    expect(staleSnap.isStale).toBe(true);
    expect(staleSnap.latestDaily?.date).toBe("2026-11-21");

    const freshSnap = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-22",
      dailyMetrics: staleMetrics,
      activities: [],
    });
    expect(freshSnap.isStale).toBe(false);
  });

  it("filters activities by sport category and formats pace & relative sync time accurately", () => {
    const sample = buildSampleDataset("2026-11-23");
    const activitiesWithOther: ActivityRecord[] = [
      ...sample.activities,
      {
        garminId: "other-1",
        date: "2026-11-23",
        startTimeLocal: "2026-11-23 12:00:00",
        utcOffsetSeconds: -28800,
        activityType: "cycling",
        category: "other",
        name: "Recovery Spin",
        distanceKm: 20,
        durationMinutes: 45,
        avgHr: 122,
        maxHr: 138,
        elevationGainM: 120,
      },
    ];

    const snap = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-23",
      dailyMetrics: sample.dailyMetrics,
      activities: activitiesWithOther,
    });

    expect(snap.sportCounts).toEqual({
      all: 20,
      road_run: 7,
      trail_run: 7,
      strength: 5,
      other: 1,
    });

    expect(filterActivitiesBySport(snap.sortedActivities, "all")).toHaveLength(20);
    expect(filterActivitiesBySport(snap.sortedActivities, "road_run")).toHaveLength(7);
    expect(filterActivitiesBySport(snap.sortedActivities, "trail_run")).toHaveLength(7);
    expect(filterActivitiesBySport(snap.sortedActivities, "strength")).toHaveLength(5);
    expect(filterActivitiesBySport(snap.sortedActivities, "other")).toHaveLength(1);

    expect(formatPaceMinPerKm(10, 48)).toBe("4:48 /km");
    expect(formatPaceMinPerKm(null, 45)).toBeNull();
    expect(formatPaceMinPerKm(0, 45)).toBeNull();

    const now = new Date("2026-11-24T12:00:00Z");
    expect(formatRelativeSyncTime(null, now)).toBe("Never synced");
    expect(formatRelativeSyncTime("2026-11-24T11:59:30Z", now)).toBe("Just now");
    expect(formatRelativeSyncTime("2026-11-24T11:45:00Z", now)).toBe("15m ago");
    expect(formatRelativeSyncTime("2026-11-24T09:00:00Z", now)).toBe("3h ago");
    expect(formatRelativeSyncTime("2026-11-22T12:00:00Z", now)).toBe("2d ago");
  });

  it("populates rhrSeries and enables readiness after syncing v2 dailySummaries with WebLocalGarminStore", async () => {
    const { storage } = createMemoryStorageLike();
    const store = new WebLocalGarminStore({ storage });
    await store.init();

    const days = [
      { date: "2026-11-20", rhr: 53, hrv: 55, sleepSeconds: 27000, stress: 26, bb: 80 },
      { date: "2026-11-21", rhr: 52, hrv: 57, sleepSeconds: 28080, stress: 24, bb: 84 },
      { date: "2026-11-22", rhr: 51, hrv: 58, sleepSeconds: 28800, stress: 22, bb: 88 },
      { date: "2026-11-23", rhr: 50, hrv: 61, sleepSeconds: 29520, stress: 19, bb: 92 },
    ];

    const client = new GarminPersonalApiClient({
      apiKeyProvider: async () => "GCDC_DASHBOARD_V2_KEY",
      sleepMs: async () => {},
      maxRetries: 0,
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.endsWith("/token")) {
          return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 });
        }
        if (u.includes("/sleep-service/")) {
          return new Response(
            JSON.stringify(
              days.map((d) => ({
                calendarDate: d.date,
                sleepTimeSeconds: d.sleepSeconds,
                sleepScores: { overall: { value: 86 } },
              }))
            ),
            { status: 200 }
          );
        }
        if (u.includes("/hrv-service/")) {
          return new Response(
            JSON.stringify({
              hrvSummaries: days.map((d) => ({
                calendarDate: d.date,
                lastNightAvg: d.hrv,
                baseline: { balancedLow: 50, balancedUpper: 58 },
                status: "BALANCED",
              })),
            }),
            { status: 200 }
          );
        }
        if (u.includes("/v2/dailysummaries")) {
          return new Response(
            JSON.stringify({
              data: days.map((d) => ({
                calendarDate: d.date,
                heartRate: { restingValue: d.rhr },
                stress: { avgLevel: d.stress },
                bodyBattery: { maxValue: d.bb },
              })),
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      },
    });

    const sync = new GarminSyncService(client, store);
    const outcome = await sync.syncNow({ todayIso: "2026-11-24" });
    expect(outcome.ok).toBe(true);
    expect(outcome.metadata.coverage?.rhrDays).toBe(4);

    const [dailyMetrics, activities, dataset, syncMetadata] = await Promise.all([
      store.getDailyMetrics(),
      store.getActivities(),
      store.toAnalyticsDataset(),
      store.getSyncMetadata(),
    ]);

    const snapshot = buildDashboardSnapshot({
      mode: "live",
      anchorDate: "2026-11-23",
      dailyMetrics,
      activities,
      dataset,
      syncMetadata,
      now: new Date("2026-11-24T12:00:00Z"),
    });

    expect(snapshot.readiness.available).toBe(true);
    expect(snapshot.readiness.missing_inputs).toEqual([]);
    expect(snapshot.latestDaily?.restingHr).toBe(50);
    expect(snapshot.rhrSeries).toHaveLength(7);
    expect(snapshot.rhrSeries.slice(3).map((p) => p.value)).toEqual([53, 52, 51, 50]);
  });
});
