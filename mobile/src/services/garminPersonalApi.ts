/**
 * TypeScript client for Garmin's official Connect Personal API (GAR-002).
 *
 * - Zero-server: runs directly in Expo Go / Android APK against
 *   https://personal.connectapi.garmin.com, or against the local dev CORS proxy on Expo Web.
 * - Never logs or embeds API keys or bearer tokens in errors or outputs.
 */

import type { ActivityCategory, ActivityRecord, DailyMetricRecord } from "../types/garmin";

export const DEFAULT_GARMIN_API_BASE_URL = "https://personal.connectapi.garmin.com";
export const LOCAL_WEB_PROXY_BASE_URL = "http://127.0.0.1:8787";

const TOKEN_EXCHANGE_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const DEFAULT_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000; // Renew 5 minutes before expiry

export const GARMIN_RANGE_LIMITS = {
  stressDays: 28,
  sleepDays: 31,
  bodyBatteryDays: 31,
  hrvDays: 365,
  dailySummaryDays: 30,
  activityPageLimit: 50,
} as const;

const TRAIL_RUN_TYPES = new Set(["trail_run", "trail_running", "trailrun"]);
const ROAD_RUN_TYPES = new Set([
  "run",
  "running",
  "road_run",
  "roadrunning",
  "street_running",
  "treadmill_running",
  "track_running",
]);
const STRENGTH_TYPES = new Set([
  "strength_training",
  "strength",
  "indoor_cardio",
  "hiit",
  "crossfit",
  "weight_training",
]);

export class GarminAuthError extends Error {
  readonly status?: number;
  readonly requiresKeyReplacement: boolean;

  constructor(message: string, options: { status?: number; requiresKeyReplacement?: boolean } = {}) {
    super(message);
    this.name = "GarminAuthError";
    this.status = options.status;
    this.requiresKeyReplacement = options.requiresKeyReplacement ?? false;
  }
}

export class GarminApiError extends Error {
  readonly status: number;
  readonly endpoint: string;

  constructor(message: string, status: number, endpoint: string) {
    super(message);
    this.name = "GarminApiError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

export interface BearerToken {
  token: string;
  expiresAtMs: number;
}

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface GarminPersonalApiOptions {
  apiKeyProvider: () => Promise<string | null>;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  nowMs?: () => number;
  sleepMs?: (ms: number) => Promise<void>;
  maxRetries?: number;
  initialBackoffMs?: number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    if (typeof Buffer !== "undefined") {
      return Buffer.from(padded, "base64").toString("utf8");
    }
    if (typeof atob === "function") {
      return atob(padded);
    }
    return null;
  } catch {
    return null;
  }
}

export function extractJwtExpiryMs(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const decoded = decodeBase64Url(parts[1]);
  if (!decoded) return null;
  try {
    const payload = JSON.parse(decoded) as { exp?: unknown };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseTokenResponse(rawBody: string, nowMs: number): BearerToken {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    throw new GarminAuthError("Garmin token endpoint returned an empty response.");
  }

  let token: string | null = null;
  let expiresAtMs: number | null = null;

  if (trimmed.startsWith("{")) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      throw new GarminAuthError("Garmin token endpoint returned malformed JSON.");
    }
    const candidate = parsed.access_token ?? parsed.token ?? parsed.jwt;
    if (typeof candidate === "string" && candidate.trim()) {
      token = candidate.trim();
    }
    if (typeof parsed.expires_in === "number" && parsed.expires_in > 0) {
      expiresAtMs = nowMs + parsed.expires_in * 1000;
    } else if (typeof parsed.expiresAt === "number" && parsed.expiresAt > 0) {
      expiresAtMs = parsed.expiresAt > 1e12 ? parsed.expiresAt : parsed.expiresAt * 1000;
    } else if (typeof parsed.expiresAt === "string") {
      const parsedDate = Date.parse(parsed.expiresAt);
      if (Number.isFinite(parsedDate)) {
        expiresAtMs = parsedDate;
      }
    }
  } else {
    token = trimmed.replace(/^"|"$/g, "");
  }

  if (!token) {
    throw new GarminAuthError("Garmin token response did not contain a bearer token.");
  }

  const resolvedExpiry = expiresAtMs ?? extractJwtExpiryMs(token) ?? nowMs + DEFAULT_TOKEN_TTL_MS;
  return { token, expiresAtMs: resolvedExpiry };
}

export function splitDateRange(
  startDate: string,
  endDate: string,
  maxDaysPerChunk: number
): Array<{ start: string; end: string }> {
  const start = parseIsoDateUtc(startDate);
  const end = parseIsoDateUtc(endDate);
  if (start > end) {
    return [];
  }

  const chunks: Array<{ start: string; end: string }> = [];
  let cursor = new Date(start.getTime());
  while (cursor <= end) {
    const chunkEnd = new Date(cursor.getTime());
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + Math.max(1, maxDaysPerChunk) - 1);
    const clampedEnd = chunkEnd > end ? end : chunkEnd;
    chunks.push({
      start: formatIsoDateUtc(cursor),
      end: formatIsoDateUtc(clampedEnd),
    });
    cursor = new Date(clampedEnd.getTime());
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return chunks;
}

export function parseIsoDateUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatIsoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(dateStr: string, deltaDays: number): string {
  const dt = parseIsoDateUtc(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDateUtc(dt);
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseGarminTimestampAsUtcMs(ts: string): number {
  const trimmed = ts.trim().replace(" ", "T");
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    return Date.parse(trimmed);
  }
  return Date.parse(`${trimmed}Z`);
}

export function classifyActivityCategory(rawTypeKey: string): ActivityCategory {
  const normalized = rawTypeKey.toLowerCase().trim();
  if (TRAIL_RUN_TYPES.has(normalized) || (normalized.includes("trail") && normalized.includes("run"))) {
    return "trail_run";
  }
  if (ROAD_RUN_TYPES.has(normalized) || normalized.includes("run")) {
    return "road_run";
  }
  if (STRENGTH_TYPES.has(normalized) || normalized.includes("strength")) {
    return "strength";
  }
  return "other";
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function normalizeActivityPayload(raw: Record<string, unknown>): ActivityRecord | null {
  const idRaw = raw.activityId ?? raw.id;
  if (idRaw === undefined || idRaw === null || String(idRaw).trim() === "") {
    return null;
  }

  const activityTypeObj =
    raw.activityType && typeof raw.activityType === "object"
      ? (raw.activityType as Record<string, unknown>)
      : null;
  const activityType =
    asNullableString(activityTypeObj?.typeKey) ??
    asNullableString(raw.activityType) ??
    asNullableString(raw.type) ??
    "other";

  const startTimeLocal = asNullableString(raw.startTimeLocal) ?? asNullableString(raw.startTimeGMT);
  const dateStr =
    asNullableString(raw.calendarDate)?.slice(0, 10) ??
    (startTimeLocal ? startTimeLocal.slice(0, 10) : null);
  if (!dateStr) {
    return null;
  }

  let utcOffsetSeconds: number | null = asFiniteNumber(raw.utcOffsetSeconds);
  if (utcOffsetSeconds === null && typeof raw.startTimeLocal === "string" && typeof raw.startTimeGMT === "string") {
    const localMs = parseGarminTimestampAsUtcMs(raw.startTimeLocal);
    const gmtMs = parseGarminTimestampAsUtcMs(raw.startTimeGMT);
    if (Number.isFinite(localMs) && Number.isFinite(gmtMs)) {
      utcOffsetSeconds = Math.round((localMs - gmtMs) / 1000);
    }
  }

  // Explicit unit conversions per Garmin Personal API spec:
  // distance is in meters -> km; duration is in seconds -> minutes.
  const distanceMeters = asFiniteNumber(raw.distance);
  const durationSeconds = asFiniteNumber(raw.duration);

  return {
    garminId: String(idRaw),
    date: dateStr,
    startTimeLocal,
    utcOffsetSeconds,
    activityType,
    category: classifyActivityCategory(activityType),
    name: asNullableString(raw.activityName) ?? asNullableString(raw.name),
    distanceKm: distanceMeters !== null ? roundTo(distanceMeters / 1000, 4) : null,
    durationMinutes: durationSeconds !== null ? roundTo(durationSeconds / 60, 2) : null,
    avgHr: asFiniteNumber(raw.averageHR ?? raw.avgHR ?? raw.avg_hr),
    maxHr: asFiniteNumber(raw.maxHR ?? raw.max_hr),
    elevationGainM: asFiniteNumber(raw.elevationGain ?? raw.totalElevationGain),
  };
}

export function normalizeSleepPayload(
  payload: unknown
): Map<string, { sleepDurationHours: number | null; sleepScore: number | null }> {
  const result = new Map<string, { sleepDurationHours: number | null; sleepScore: number | null }>();
  const items = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as Record<string, unknown>).dailySleepDTOs)
      ? ((payload as Record<string, unknown>).dailySleepDTOs as unknown[])
      : payload && typeof payload === "object" && (payload as Record<string, unknown>).dailySleepDTO
        ? [(payload as Record<string, unknown>).dailySleepDTO]
        : [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const dto =
      row.dailySleepDTO && typeof row.dailySleepDTO === "object"
        ? (row.dailySleepDTO as Record<string, unknown>)
        : row;
    const date = asNullableString(dto.calendarDate)?.slice(0, 10);
    if (!date) continue;

    const sleepSeconds = asFiniteNumber(dto.sleepTimeSeconds ?? dto.totalSleepSeconds);
    const sleepScores =
      dto.sleepScores && typeof dto.sleepScores === "object"
        ? (dto.sleepScores as Record<string, unknown>)
        : null;
    const overallScoreObj =
      sleepScores?.overall && typeof sleepScores.overall === "object"
        ? (sleepScores.overall as Record<string, unknown>)
        : null;
    const sleepScore = asFiniteNumber(overallScoreObj?.value ?? dto.sleepScore);

    result.set(date, {
      sleepDurationHours: sleepSeconds !== null ? roundTo(sleepSeconds / 3600, 2) : null,
      sleepScore,
    });
  }
  return result;
}

export function normalizeHrvPayload(
  payload: unknown
): Map<string, { hrvValue: number | null; hrvBaseline: number | null; hrvStatus: string | null }> {
  const result = new Map<
    string,
    { hrvValue: number | null; hrvBaseline: number | null; hrvStatus: string | null }
  >();
  const items = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as Record<string, unknown>).hrvSummaries)
      ? ((payload as Record<string, unknown>).hrvSummaries as unknown[])
      : [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const date = asNullableString(row.calendarDate)?.slice(0, 10);
    if (!date) continue;

    const baselineObj =
      row.baseline && typeof row.baseline === "object"
        ? (row.baseline as Record<string, unknown>)
        : null;
    const balancedLow = asFiniteNumber(baselineObj?.balancedLow);
    const balancedUpper = asFiniteNumber(baselineObj?.balancedUpper);
    const computedBaseline =
      balancedLow !== null && balancedUpper !== null
        ? roundTo((balancedLow + balancedUpper) / 2, 1)
        : asFiniteNumber(row.weeklyAvg ?? row.hrvBaseline);

    const hrvValue = asFiniteNumber(row.lastNightAvg ?? row.hrvValue ?? row.weeklyAvg);
    const hrvStatus = asNullableString(row.status);

    result.set(date, {
      hrvValue,
      hrvBaseline: computedBaseline,
      hrvStatus,
    });
  }
  return result;
}

export function normalizeStressPayload(payload: unknown): Map<string, { stress: number | null }> {
  const result = new Map<string, { stress: number | null }>();
  const items = Array.isArray(payload) ? payload : [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const date = asNullableString(row.calendarDate)?.slice(0, 10);
    if (!date) continue;

    const values =
      row.values && typeof row.values === "object" ? (row.values as Record<string, unknown>) : row;
    const rawStress = asFiniteNumber(
      values.overallStressLevel ?? values.avgStressLevel ?? values.averageStressLevel ?? values.stress
    );
    // Garmin uses negative sentinel values (e.g. -1, -2) when unmeasured.
    const stress = rawStress !== null && rawStress >= 0 ? rawStress : null;
    result.set(date, { stress });
  }
  return result;
}

function firstNonNegativeNumber(...values: unknown[]): number | null {
  for (const val of values) {
    const n = asFiniteNumber(val);
    if (n !== null && n >= 0) {
      return n;
    }
  }
  return null;
}

function firstPositiveNumber(...values: unknown[]): number | null {
  for (const val of values) {
    const n = asFiniteNumber(val);
    if (n !== null && n > 0) {
      return n;
    }
  }
  return null;
}

export function normalizeBodyBatteryPayload(
  payload: unknown
): Map<string, { bodyBattery: number | null }> {
  const result = new Map<string, { bodyBattery: number | null }>();
  const items = Array.isArray(payload) ? payload : [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const date = asNullableString(row.date ?? row.calendarDate)?.slice(0, 10);
    if (!date) continue;

    // Ignore negative unmeasured sentinels (e.g. -1, -2) and delta fields like `charged`.
    let bodyBattery = firstNonNegativeNumber(
      row.bodyBatteryMostRecentValue,
      row.bodyBatteryHighestValue,
      row.highestValue,
      row.mostRecentValue
    );

    if (bodyBattery === null && Array.isArray(row.bodyBatteryValuesArray)) {
      const readings = (row.bodyBatteryValuesArray as unknown[])
        .map((pair) => {
          if (!Array.isArray(pair)) return null;
          // Support both 2-tuple [ts, level] and 4-tuple [ts, "MEASURED", level, version].
          return asFiniteNumber(pair[1]) ?? asFiniteNumber(pair[2]);
        })
        .filter((v): v is number => v !== null && v >= 0);
      if (readings.length > 0) {
        bodyBattery = readings[readings.length - 1];
      }
    }

    result.set(date, { bodyBattery });
  }
  return result;
}

export function normalizeDailySummariesPayload(
  payload: unknown
): Map<string, { restingHr: number | null; stress: number | null; bodyBattery: number | null }> {
  const result = new Map<
    string,
    { restingHr: number | null; stress: number | null; bodyBattery: number | null }
  >();

  let items: unknown[] = [];
  if (Array.isArray(payload)) {
    items = payload;
  } else {
    const obj = asRecord(payload);
    if (obj) {
      const candidateArray = [obj.data, obj.dailySummaries, obj.summaries, obj.items, obj.values].find(
        Array.isArray
      );
      if (candidateArray) {
        items = candidateArray;
      } else if ((obj.calendarDate ?? obj.date ?? obj.summaryDate) != null) {
        items = [obj];
      }
    }
  }

  for (const item of items) {
    const row = asRecord(item);
    if (!row) continue;
    const date = asNullableString(row.calendarDate ?? row.date ?? row.summaryDate)?.slice(0, 10);
    if (!date) continue;

    const heartRateObj = asRecord(row.heartRate ?? row.heart_rate);
    const stressObj = asRecord(row.stress);
    const bodyBatteryObj = asRecord(row.bodyBattery ?? row.body_battery);

    const rhr = firstPositiveNumber(
      heartRateObj?.restingValue,
      heartRateObj?.restingHeartRate,
      heartRateObj?.resting,
      row.restingHeartRate,
      row.restingHeartRateInBeatsPerMinute,
      row.restingHr
    );
    const rawStress = asFiniteNumber(
      row.averageStressLevel ??
        stressObj?.avgLevel ??
        stressObj?.averageLevel ??
        stressObj?.overallStressLevel ??
        (typeof row.stress === "number" ? row.stress : null)
    );
    const bb = firstNonNegativeNumber(
      row.bodyBatteryMostRecentValue,
      row.bodyBatteryHighestValue,
      row.bodyBatteryAtWakeTime,
      bodyBatteryObj?.mostRecentValue,
      bodyBatteryObj?.maxValue,
      bodyBatteryObj?.highestValue,
      bodyBatteryObj?.atWakeTime
    );

    result.set(date, {
      restingHr: rhr,
      stress: rawStress !== null && rawStress >= 0 ? rawStress : null,
      bodyBattery: bb,
    });
  }
  return result;
}

export function normalizeDailyHeartRatePayload(
  payload: unknown
): { date: string | null; restingHr: number | null } {
  let obj: Record<string, unknown> | null = null;
  if (Array.isArray(payload)) {
    obj = payload.map(asRecord).find((item): item is Record<string, unknown> => item !== null) ?? null;
  } else {
    const root = asRecord(payload);
    if (root) {
      obj = asRecord(root.data) ?? root;
    }
  }
  if (!obj) {
    return { date: null, restingHr: null };
  }

  const date = asNullableString(obj.calendarDate ?? obj.date)?.slice(0, 10) ?? null;
  const heartRateObj = asRecord(obj.heartRate ?? obj.heart_rate);
  const restingHr = firstPositiveNumber(
    heartRateObj?.restingValue,
    heartRateObj?.restingHeartRate,
    obj.restingHeartRate,
    obj.restingHeartRateInBeatsPerMinute,
    obj.restingHr,
    obj.lastSevenDaysAvgRestingHeartRate
  );

  return { date, restingHr };
}

function parseRetryAfterHeaderMs(response: Response): number | null {
  const header = response.headers?.get?.("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const targetMs = Date.parse(header);
  if (Number.isFinite(targetMs)) {
    return Math.max(0, targetMs - Date.now());
  }
  return null;
}

export class PersonalApiAuthenticator {
  private cachedToken: BearerToken | null = null;
  private inFlightExchange: Promise<BearerToken> | null = null;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly nowMs: () => number;
  private readonly sleepMs: (ms: number) => Promise<void>;
  private readonly maxRetries: number;
  private readonly initialBackoffMs: number;

  constructor(private readonly options: GarminPersonalApiOptions) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_GARMIN_API_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.sleepMs = options.sleepMs ?? defaultSleep;
    this.maxRetries = options.maxRetries ?? 3;
    this.initialBackoffMs = options.initialBackoffMs ?? 250;
  }

  clearCachedToken(): void {
    this.cachedToken = null;
  }

  async getBearerToken(forceRefresh = false, failedToken?: string): Promise<string> {
    const now = this.nowMs();

    // If caller failed with an older token, and a newer cached token already exists, reuse it.
    if (
      this.cachedToken &&
      now < this.cachedToken.expiresAtMs - TOKEN_REFRESH_BUFFER_MS &&
      (!forceRefresh || (failedToken !== undefined && this.cachedToken.token !== failedToken))
    ) {
      return this.cachedToken.token;
    }

    // Single-flight deduplication: concurrent callers share one in-flight token exchange.
    if (this.inFlightExchange) {
      const resolved = await this.inFlightExchange;
      return resolved.token;
    }

    if (forceRefresh) {
      this.cachedToken = null;
    }

    const exchangePromise = this.exchangeTokenWithRetry().finally(() => {
      this.inFlightExchange = null;
    });
    this.inFlightExchange = exchangePromise;
    const resolved = await exchangePromise;
    return resolved.token;
  }

  private async exchangeTokenWithRetry(): Promise<BearerToken> {
    const apiKey = await this.options.apiKeyProvider();
    if (!apiKey || !apiKey.trim()) {
      throw new GarminAuthError(
        "No Garmin Personal API key configured. Add your key in Settings to sync.",
        { requiresKeyReplacement: true }
      );
    }

    let attempt = 0;
    while (true) {
      const response = await this.fetchImpl(`${this.baseUrl}${TOKEN_EXCHANGE_PATH}`, {
        method: "POST",
        headers: {
          Authorization: `ApiKey ${apiKey.trim()}`,
          Accept: "text/plain, application/json;q=0.9, */*;q=0.8",
        },
      });

      if (response.status === 401 || response.status === 403) {
        this.cachedToken = null;
        throw new GarminAuthError(
          "Garmin Personal API key is invalid or expired. Generate a new key in Garmin Connect settings and update it in the app.",
          { status: response.status, requiresKeyReplacement: true }
        );
      }

      if ((response.status === 429 || response.status >= 500) && attempt < this.maxRetries) {
        const retryAfter = parseRetryAfterHeaderMs(response);
        const backoff = retryAfter ?? this.initialBackoffMs * 2 ** attempt;
        attempt += 1;
        await this.sleepMs(backoff);
        continue;
      }

      if (!response.ok) {
        throw new GarminApiError(
          `Failed to exchange Garmin Personal API key (HTTP ${response.status}).`,
          response.status,
          TOKEN_EXCHANGE_PATH
        );
      }

      const bodyText = await response.text();
      const parsed = parseTokenResponse(bodyText, this.nowMs());
      this.cachedToken = parsed;
      return parsed;
    }
  }
}

export class GarminPersonalApiClient {
  readonly auth: PersonalApiAuthenticator;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly sleepMs: (ms: number) => Promise<void>;
  private readonly maxRetries: number;
  private readonly initialBackoffMs: number;

  constructor(options: GarminPersonalApiOptions) {
    this.auth = new PersonalApiAuthenticator(options);
    this.baseUrl = (options.baseUrl ?? DEFAULT_GARMIN_API_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.sleepMs = options.sleepMs ?? defaultSleep;
    this.maxRetries = options.maxRetries ?? 3;
    this.initialBackoffMs = options.initialBackoffMs ?? 250;
  }

  async getJson<T = unknown>(path: string): Promise<T> {
    let token = await this.auth.getBearerToken(false);
    let retriedAuth = false;
    let attempt = 0;

    while (true) {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json, */*;q=0.8",
        },
      });

      if (response.status === 401 && !retriedAuth) {
        retriedAuth = true;
        token = await this.auth.getBearerToken(true, token);
        continue;
      }

      if (response.status === 401) {
        throw new GarminAuthError(
          "Garmin Personal API authorization failed after token renewal. Please replace your API key.",
          { status: 401, requiresKeyReplacement: true }
        );
      }

      if ((response.status === 429 || response.status >= 500) && attempt < this.maxRetries) {
        const retryAfter = parseRetryAfterHeaderMs(response);
        const backoff = retryAfter ?? this.initialBackoffMs * 2 ** attempt;
        attempt += 1;
        await this.sleepMs(backoff);
        continue;
      }

      if (!response.ok) {
        throw new GarminApiError(
          `Garmin Personal API request failed with HTTP ${response.status}`,
          response.status,
          path
        );
      }

      const text = await response.text();
      if (!text.trim()) {
        return [] as unknown as T;
      }
      return JSON.parse(text) as T;
    }
  }

  async fetchActivities(startDate: string, endDate: string, maxPages = 20): Promise<ActivityRecord[]> {
    const limit = GARMIN_RANGE_LIMITS.activityPageLimit;
    const collected: ActivityRecord[] = [];
    const seenIds = new Set<string>();

    for (let page = 0; page < maxPages; page += 1) {
      const start = page * limit;
      const query = new URLSearchParams({
        start: String(start),
        limit: String(limit),
        startDate,
        endDate,
      });
      const payload = await this.getJson<unknown>(
        `/activitylist-service/activities/search/activities?${query.toString()}`
      );
      if (!Array.isArray(payload) || payload.length === 0) {
        break;
      }

      let datedCount = 0;
      let allItemsBeforeStart = true;
      for (const raw of payload) {
        if (!raw || typeof raw !== "object") continue;
        const normalized = normalizeActivityPayload(raw as Record<string, unknown>);
        if (!normalized) continue;
        datedCount += 1;
        if (normalized.date < startDate) {
          continue;
        }
        allItemsBeforeStart = false;
        if (normalized.date > endDate) {
          continue;
        }
        if (!seenIds.has(normalized.garminId)) {
          seenIds.add(normalized.garminId);
          collected.push(normalized);
        }
      }

      if (payload.length < limit || (datedCount > 0 && allItemsBeforeStart)) {
        break;
      }
    }

    return collected;
  }

  async fetchSleepRange(
    startDate: string,
    endDate: string
  ): Promise<Map<string, { sleepDurationHours: number | null; sleepScore: number | null }>> {
    const merged = new Map<string, { sleepDurationHours: number | null; sleepScore: number | null }>();
    for (const chunk of splitDateRange(startDate, endDate, GARMIN_RANGE_LIMITS.sleepDays)) {
      const payload = await this.getJson<unknown>(
        `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${chunk.start}&endDate=${chunk.end}`
      );
      for (const [date, val] of normalizeSleepPayload(payload)) {
        merged.set(date, val);
      }
    }
    return merged;
  }

  async fetchHrvRange(
    startDate: string,
    endDate: string
  ): Promise<Map<string, { hrvValue: number | null; hrvBaseline: number | null; hrvStatus: string | null }>> {
    const merged = new Map<
      string,
      { hrvValue: number | null; hrvBaseline: number | null; hrvStatus: string | null }
    >();
    for (const chunk of splitDateRange(startDate, endDate, GARMIN_RANGE_LIMITS.hrvDays)) {
      const payload = await this.getJson<unknown>(`/hrv-service/hrv/daily/${chunk.start}/${chunk.end}`);
      for (const [date, val] of normalizeHrvPayload(payload)) {
        merged.set(date, val);
      }
    }
    return merged;
  }

  async fetchStressRange(startDate: string, endDate: string): Promise<Map<string, { stress: number | null }>> {
    const merged = new Map<string, { stress: number | null }>();
    for (const chunk of splitDateRange(startDate, endDate, GARMIN_RANGE_LIMITS.stressDays)) {
      const payload = await this.getJson<unknown>(
        `/usersummary-service/stats/stress/daily/${chunk.start}/${chunk.end}`
      );
      for (const [date, val] of normalizeStressPayload(payload)) {
        merged.set(date, val);
      }
    }
    return merged;
  }

  async fetchBodyBatteryRange(
    startDate: string,
    endDate: string
  ): Promise<Map<string, { bodyBattery: number | null }>> {
    const merged = new Map<string, { bodyBattery: number | null }>();
    for (const chunk of splitDateRange(startDate, endDate, GARMIN_RANGE_LIMITS.bodyBatteryDays)) {
      const payload = await this.getJson<unknown>(
        `/wellness-service/wellness/bodyBattery/reports/daily?startDate=${chunk.start}&endDate=${chunk.end}`
      );
      for (const [date, val] of normalizeBodyBatteryPayload(payload)) {
        merged.set(date, val);
      }
    }
    return merged;
  }

  async fetchDailySummariesRange(
    startDate: string,
    endDate: string
  ): Promise<Map<string, { restingHr: number | null; stress: number | null; bodyBattery: number | null }>> {
    const merged = new Map<
      string,
      { restingHr: number | null; stress: number | null; bodyBattery: number | null }
    >();
    for (const chunk of splitDateRange(startDate, endDate, GARMIN_RANGE_LIMITS.dailySummaryDays)) {
      const payload = await this.getJson<unknown>(
        `/usersummary-service/v2/dailysummaries?startDate=${chunk.start}&endDate=${chunk.end}`
      );
      for (const [date, val] of normalizeDailySummariesPayload(payload)) {
        merged.set(date, val);
      }
    }
    return merged;
  }

  async fetchDailyHeartRateRange(
    startDate: string,
    endDate: string,
    concurrency = 4
  ): Promise<Map<string, { restingHr: number | null }>> {
    const merged = new Map<string, { restingHr: number | null }>();
    const startNorm = startDate.slice(0, 10);
    const endNorm = endDate.slice(0, 10);
    if (startNorm > endNorm) {
      return merged;
    }

    const dates: string[] = [];
    let cursor = startNorm;
    while (cursor <= endNorm) {
      dates.push(cursor);
      cursor = addDaysIso(cursor, 1);
    }

    const batchSize = Number.isFinite(concurrency) ? Math.max(1, Math.floor(concurrency)) : 4;
    let firstOtherError: unknown = null;
    let otherErrorCount = 0;

    for (let i = 0; i < dates.length; i += batchSize) {
      const chunk = dates.slice(i, i + batchSize);
      const results = await Promise.all(
        chunk.map(async (date) => {
          try {
            const payload = await this.getJson<unknown>(
              `/wellness-service/wellness/dailyHeartRate?date=${date}`
            );
            return { date, parsed: normalizeDailyHeartRatePayload(payload) };
          } catch (err) {
            if (err instanceof GarminAuthError) {
              throw err;
            }
            if (err instanceof GarminApiError && (err.status === 404 || err.status === 204)) {
              return null;
            }
            otherErrorCount += 1;
            if (firstOtherError === null) {
              firstOtherError = err;
            }
            return null;
          }
        })
      );

      for (const entry of results) {
        if (entry && entry.parsed.restingHr !== null) {
          merged.set(entry.parsed.date ?? entry.date, { restingHr: entry.parsed.restingHr });
        }
      }
    }

    if (dates.length > 0 && otherErrorCount === dates.length && firstOtherError !== null) {
      throw firstOtherError;
    }

    return merged;
  }
}

export function mergeDailyMetrics(
  dates: Iterable<string>,
  sources: {
    sleep?: Map<string, { sleepDurationHours: number | null; sleepScore: number | null }>;
    hrv?: Map<string, { hrvValue: number | null; hrvBaseline: number | null; hrvStatus: string | null }>;
    stress?: Map<string, { stress: number | null }>;
    bodyBattery?: Map<string, { bodyBattery: number | null }>;
    dailySummaries?: Map<
      string,
      { restingHr: number | null; stress: number | null; bodyBattery: number | null }
    >;
  }
): DailyMetricRecord[] {
  const uniqueDates = Array.from(new Set(dates)).sort();
  return uniqueDates.map((date) => {
    const s = sources.sleep?.get(date);
    const h = sources.hrv?.get(date);
    const st = sources.stress?.get(date);
    const bb = sources.bodyBattery?.get(date);
    const ds = sources.dailySummaries?.get(date);

    return {
      date,
      sleepDurationHours: s?.sleepDurationHours ?? null,
      sleepScore: s?.sleepScore ?? null,
      hrvValue: h?.hrvValue ?? null,
      hrvBaseline: h?.hrvBaseline ?? null,
      hrvStatus: h?.hrvStatus ?? null,
      restingHr: ds?.restingHr ?? null,
      stress: st?.stress ?? ds?.stress ?? null,
      bodyBattery: bb?.bodyBattery ?? ds?.bodyBattery ?? null,
    };
  });
}
