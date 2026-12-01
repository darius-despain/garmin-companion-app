import type {
  ActivityCategory,
  ActivityRecord,
  AnalyticsDataset,
  CheckInRecord,
  DailyMetricRecord,
  SyncCoverage,
  SyncMetadata,
} from "../types/garmin";

export type StoreBackendKind = "sqlite" | "web-local" | "memory";

export interface GarminDataStore {
  init(): Promise<void>;
  upsertDailyMetrics(records: DailyMetricRecord[], nowIso?: string): Promise<number>;
  upsertActivities(activities: ActivityRecord[], nowIso?: string): Promise<number>;
  getDailyMetrics(startDate?: string, endDate?: string): Promise<DailyMetricRecord[]>;
  getActivities(options?: {
    startDate?: string;
    endDate?: string;
    category?: ActivityCategory;
  }): Promise<ActivityRecord[]>;
  saveCheckIn(checkIn: Omit<CheckInRecord, "id">): Promise<number>;
  getCheckIns(startDate?: string, endDate?: string): Promise<CheckInRecord[]>;
  setMeta(key: string, value: string, nowIso?: string): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  saveSyncMetadata(meta: SyncMetadata, nowIso?: string): Promise<void>;
  getSyncMetadata(): Promise<SyncMetadata>;
  computeCoverage(requestedStart: string, requestedEnd: string): Promise<SyncCoverage>;
  toAnalyticsDataset(startDate?: string, endDate?: string): Promise<AnalyticsDataset>;
}

export interface OpenedStore {
  store: GarminDataStore;
  backend: StoreBackendKind;
}
