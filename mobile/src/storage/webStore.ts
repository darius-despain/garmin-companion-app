/**
 * Web-safe persistent store backed by browser localStorage with automatic
 * fallback to in-memory storage when localStorage is unavailable or throws.
 *
 * - Zero react-native / expo-sqlite imports so Metro Web never bundles WASM
 *   and Node Vitest tests run directly without native dependencies.
 * - Persists ONLY non-secret synced metrics, activities, check-ins, and sync metadata.
 * - Never stores API keys or bearer tokens.
 */

import type {
  ActivityCategory,
  ActivityRecord,
  AnalyticsActivity,
  AnalyticsDataset,
  CheckInRecord,
  DailyMetricRecord,
  SyncCoverage,
  SyncMetadata,
} from "../types/garmin";
import type { GarminDataStore } from "./storeTypes";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WebLocalGarminStoreOptions {
  storageKey?: string;
  storage?: StorageLike | null;
}

interface PersistedWebCache {
  dailyMetrics: Record<string, DailyMetricRecord>;
  activities: Record<string, ActivityRecord>;
  meta: Record<string, string>;
  checkIns: CheckInRecord[];
  nextCheckInId: number;
}

const DEFAULT_STORAGE_KEY = "garmin_companion_cache_v1";

function compareAsc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareDesc(a: string, b: string): number {
  return a < b ? 1 : a > b ? -1 : 0;
}

function probeGlobalLocalStorage(storageKey: string): StorageLike | null {
  try {
    if (typeof globalThis === "undefined" || !("localStorage" in globalThis)) {
      return null;
    }
    const candidate = (globalThis as { localStorage?: unknown }).localStorage;
    if (
      !candidate ||
      typeof candidate !== "object" ||
      typeof (candidate as StorageLike).getItem !== "function" ||
      typeof (candidate as StorageLike).setItem !== "function" ||
      typeof (candidate as StorageLike).removeItem !== "function"
    ) {
      return null;
    }
    const storage = candidate as StorageLike;
    const probeKey = `${storageKey}__probe__`;
    storage.setItem(probeKey, "1");
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

function defaultSyncMetadata(): SyncMetadata {
  return {
    lastSyncAt: null,
    lastSuccessfulSyncAt: null,
    requestedStart: null,
    requestedEnd: null,
    coverage: null,
    warnings: [],
  };
}

export class WebLocalGarminStore implements GarminDataStore {
  readonly backend: "web-local" | "memory";
  private readonly storageKey: string;
  private readonly storage: StorageLike | null;

  private readonly dailyMetrics = new Map<string, DailyMetricRecord>();
  private readonly activities = new Map<string, ActivityRecord>();
  private readonly meta = new Map<string, string>();
  private checkIns: CheckInRecord[] = [];
  private nextCheckInId = 1;

  constructor(options: WebLocalGarminStoreOptions = {}) {
    this.storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    if (options.storage === null) {
      this.storage = null;
      this.backend = "memory";
    } else if (options.storage !== undefined) {
      this.storage = options.storage;
      this.backend = "web-local";
    } else {
      const probed = probeGlobalLocalStorage(this.storageKey);
      this.storage = probed;
      this.backend = probed ? "web-local" : "memory";
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      const payload: PersistedWebCache = {
        dailyMetrics: Object.fromEntries(this.dailyMetrics),
        activities: Object.fromEntries(this.activities),
        meta: Object.fromEntries(this.meta),
        checkIns: this.checkIns,
        nextCheckInId: this.nextCheckInId,
      };
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Keep in-memory state consistent if quota is exceeded or storage becomes read-only.
    }
  }

  async init(): Promise<void> {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedWebCache>;

      if (parsed.dailyMetrics && typeof parsed.dailyMetrics === "object") {
        this.dailyMetrics.clear();
        for (const [dateKey, rec] of Object.entries(parsed.dailyMetrics)) {
          if (rec && typeof rec === "object" && typeof rec.date === "string") {
            this.dailyMetrics.set(dateKey, { ...rec });
          }
        }
      }

      if (parsed.activities && typeof parsed.activities === "object") {
        this.activities.clear();
        for (const [idKey, act] of Object.entries(parsed.activities)) {
          if (act && typeof act === "object" && typeof act.garminId === "string") {
            this.activities.set(idKey, { ...act });
          }
        }
      }

      if (parsed.meta && typeof parsed.meta === "object") {
        this.meta.clear();
        for (const [k, v] of Object.entries(parsed.meta)) {
          if (typeof v === "string") {
            this.meta.set(k, v);
          }
        }
      }

      if (Array.isArray(parsed.checkIns)) {
        this.checkIns = parsed.checkIns
          .filter((c): c is CheckInRecord => Boolean(c && typeof c === "object" && typeof c.date === "string"))
          .map((c) => ({ ...c }));
      }

      if (typeof parsed.nextCheckInId === "number" && Number.isFinite(parsed.nextCheckInId) && parsed.nextCheckInId >= 1) {
        this.nextCheckInId = parsed.nextCheckInId;
      } else if (this.checkIns.length > 0) {
        const maxId = Math.max(...this.checkIns.map((c) => c.id ?? 0));
        this.nextCheckInId = maxId + 1;
      }
    } catch {
      // Corrupt persisted JSON: keep empty initialized state without crashing.
    }
  }

  async upsertDailyMetrics(records: DailyMetricRecord[], nowIso = new Date().toISOString()): Promise<number> {
    if (records.length === 0) return 0;

    for (const rec of records) {
      const prev = this.dailyMetrics.get(rec.date);
      this.dailyMetrics.set(rec.date, {
        date: rec.date,
        sleepDurationHours: rec.sleepDurationHours ?? prev?.sleepDurationHours ?? null,
        sleepScore: rec.sleepScore ?? prev?.sleepScore ?? null,
        hrvValue: rec.hrvValue ?? prev?.hrvValue ?? null,
        hrvBaseline: rec.hrvBaseline ?? prev?.hrvBaseline ?? null,
        hrvStatus: rec.hrvStatus ?? prev?.hrvStatus ?? null,
        restingHr: rec.restingHr ?? prev?.restingHr ?? null,
        stress: rec.stress ?? prev?.stress ?? null,
        bodyBattery: rec.bodyBattery ?? prev?.bodyBattery ?? null,
        updatedAt: nowIso,
      });
    }

    this.persist();
    return records.length;
  }

  async upsertActivities(activities: ActivityRecord[], nowIso = new Date().toISOString()): Promise<number> {
    if (activities.length === 0) return 0;

    for (const act of activities) {
      this.activities.set(act.garminId, {
        garminId: act.garminId,
        date: act.date,
        startTimeLocal: act.startTimeLocal ?? null,
        utcOffsetSeconds: act.utcOffsetSeconds ?? null,
        activityType: act.activityType,
        category: act.category,
        name: act.name ?? null,
        distanceKm: act.distanceKm ?? null,
        durationMinutes: act.durationMinutes ?? null,
        avgHr: act.avgHr ?? null,
        maxHr: act.maxHr ?? null,
        elevationGainM: act.elevationGainM ?? null,
        updatedAt: nowIso,
      });
    }

    this.persist();
    return activities.length;
  }

  async getDailyMetrics(startDate?: string, endDate?: string): Promise<DailyMetricRecord[]> {
    const out: DailyMetricRecord[] = [];
    for (const rec of this.dailyMetrics.values()) {
      if (startDate && rec.date < startDate) continue;
      if (endDate && rec.date > endDate) continue;
      out.push({ ...rec });
    }
    out.sort((a, b) => compareAsc(a.date, b.date));
    return out;
  }

  async getActivities(
    options: {
      startDate?: string;
      endDate?: string;
      category?: ActivityCategory;
    } = {}
  ): Promise<ActivityRecord[]> {
    const out: ActivityRecord[] = [];
    for (const act of this.activities.values()) {
      if (options.startDate && act.date < options.startDate) continue;
      if (options.endDate && act.date > options.endDate) continue;
      if (options.category && act.category !== options.category) continue;
      out.push({ ...act });
    }
    out.sort((a, b) => compareDesc(a.date, b.date) || compareDesc(a.garminId, b.garminId));
    return out;
  }

  async saveCheckIn(checkIn: Omit<CheckInRecord, "id">): Promise<number> {
    const id = this.nextCheckInId;
    this.nextCheckInId += 1;
    this.checkIns.push({
      id,
      date: checkIn.date,
      rpe: checkIn.rpe,
      soreness: checkIn.soreness,
      notes: checkIn.notes,
      createdAt: checkIn.createdAt,
    });
    this.persist();
    return id;
  }

  async getCheckIns(startDate?: string, endDate?: string): Promise<CheckInRecord[]> {
    return this.checkIns
      .filter((c) => {
        if (startDate && c.date < startDate) return false;
        if (endDate && c.date > endDate) return false;
        return true;
      })
      .map((c) => ({ ...c }))
      .sort((a, b) => compareDesc(a.date, b.date) || (b.id ?? 0) - (a.id ?? 0));
  }

  async setMeta(key: string, value: string, _nowIso = new Date().toISOString()): Promise<void> {
    this.meta.set(key, value);
    this.persist();
  }

  async getMeta(key: string): Promise<string | null> {
    return this.meta.get(key) ?? null;
  }

  async saveSyncMetadata(meta: SyncMetadata, nowIso = new Date().toISOString()): Promise<void> {
    await this.setMeta("sync_metadata", JSON.stringify(meta), nowIso);
  }

  async getSyncMetadata(): Promise<SyncMetadata> {
    const raw = await this.getMeta("sync_metadata");
    if (!raw) {
      return defaultSyncMetadata();
    }
    try {
      return JSON.parse(raw) as SyncMetadata;
    } catch {
      return defaultSyncMetadata();
    }
  }

  async computeCoverage(requestedStart: string, requestedEnd: string): Promise<SyncCoverage> {
    const daily = await this.getDailyMetrics(requestedStart, requestedEnd);
    const activities = await this.getActivities({ startDate: requestedStart, endDate: requestedEnd });

    const sportCounts: Record<ActivityCategory, number> = {
      trail_run: 0,
      road_run: 0,
      strength: 0,
      other: 0,
    };
    for (const act of activities) {
      sportCounts[act.category] = (sportCounts[act.category] ?? 0) + 1;
    }

    return {
      requestedStart,
      requestedEnd,
      dailyMetricDays: daily.length,
      sleepDays: daily.filter((d) => d.sleepDurationHours !== null).length,
      hrvDays: daily.filter((d) => d.hrvValue !== null).length,
      rhrDays: daily.filter((d) => d.restingHr !== null).length,
      stressDays: daily.filter((d) => d.stress !== null).length,
      bodyBatteryDays: daily.filter((d) => d.bodyBattery !== null).length,
      activityCount: activities.length,
      sportCounts,
    };
  }

  async toAnalyticsDataset(startDate?: string, endDate?: string): Promise<AnalyticsDataset> {
    const daily = await this.getDailyMetrics(startDate, endDate);
    const activities = await this.getActivities({ startDate, endDate });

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

    for (const d of daily) {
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
}
