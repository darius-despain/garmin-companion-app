import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import { buildSampleDataset } from "../data/sampleData";
import { ExpoCredentialStore } from "../services/credentialStore";
import {
  addDaysIso,
  DEFAULT_GARMIN_API_BASE_URL,
  formatIsoDateLocal,
  GarminAuthError,
  GarminPersonalApiClient,
  LOCAL_WEB_PROXY_BASE_URL,
} from "../services/garminPersonalApi";
import { GarminSyncService, type SyncOutcome } from "../services/syncService";
import { openGarminStore } from "../storage/openStore";
import type { GarminDataStore, StoreBackendKind } from "../storage/storeTypes";
import type { ActivityRecord, DailyMetricRecord, SyncMetadata } from "../types/garmin";
import {
  buildDashboardSnapshot,
  computeSampleCoverage,
  type DashboardSnapshot,
} from "../ui/dashboardModel";

export type ProxyStatus = "checking" | "online" | "offline" | "n/a";
export type SyncMessageTone = "success" | "warning" | "error" | null;

const SAMPLE_PREF_META_KEY = "use_sample_data";
const PROXY_HEALTH_TIMEOUT_MS = 2500;

const EMPTY_SYNC_METADATA: SyncMetadata = {
  lastSyncAt: null,
  lastSuccessfulSyncAt: null,
  requestedStart: null,
  requestedEnd: null,
  coverage: null,
  warnings: [],
};

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_GARMIN_API_BASE_URL;
  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, "");
  }
  return Platform.OS === "web" ? LOCAL_WEB_PROXY_BASE_URL : DEFAULT_GARMIN_API_BASE_URL;
}

function isNetworkFailureText(text: string): boolean {
  return /fetch|network|econnrefused|load failed|timed out|abort/i.test(text);
}

export interface GarminAppController {
  isHydrating: boolean;
  storageBackend: StoreBackendKind | null;
  isWeb: boolean;
  apiBaseUrl: string;
  proxyStatus: ProxyStatus;
  useSampleData: boolean;
  hasApiKey: boolean;
  isSyncing: boolean;
  authError: string | null;
  syncMessage: string | null;
  syncMessageTone: SyncMessageTone;
  lastSyncOutcome: SyncOutcome | null;
  liveSyncMetadata: SyncMetadata;
  snapshot: DashboardSnapshot;
  setSampleDataMode(enabled: boolean): Promise<void>;
  saveApiKey(rawKey: string): Promise<{ ok: boolean; message: string }>;
  deleteApiKey(): Promise<void>;
  syncNow(options?: { forceFullRange?: boolean }): Promise<void>;
  recheckProxy(): Promise<void>;
  clearSyncBanner(): void;
}

export function useGarminApp(): GarminAppController {
  const isWeb = Platform.OS === "web";
  const apiBaseUrl = useMemo(() => resolveApiBaseUrl(), []);

  // Singletons held in refs so Web's in-memory credential store is shared across UI and API client.
  const credentialStoreRef = useRef<ExpoCredentialStore | null>(null);
  if (!credentialStoreRef.current) {
    credentialStoreRef.current = new ExpoCredentialStore();
  }

  const clientRef = useRef<GarminPersonalApiClient | null>(null);
  if (!clientRef.current) {
    const credStore = credentialStoreRef.current;
    clientRef.current = new GarminPersonalApiClient({
      apiKeyProvider: () => credStore.getApiKey(),
      baseUrl: apiBaseUrl,
    });
  }

  const storeRef = useRef<GarminDataStore | null>(null);
  const syncServiceRef = useRef<GarminSyncService | null>(null);
  const syncInFlightRef = useRef(false);
  const proxyCheckSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const [isHydrating, setIsHydrating] = useState(true);
  const [storageBackend, setStorageBackend] = useState<StoreBackendKind | null>(null);
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus>(isWeb ? "checking" : "n/a");
  const [useSampleData, setUseSampleDataState] = useState(true);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncMessageTone, setSyncMessageTone] = useState<SyncMessageTone>(null);
  const [lastSyncOutcome, setLastSyncOutcome] = useState<SyncOutcome | null>(null);

  const [liveDailyMetrics, setLiveDailyMetrics] = useState<DailyMetricRecord[]>([]);
  const [liveActivities, setLiveActivities] = useState<ActivityRecord[]>([]);
  const [liveSyncMetadata, setLiveSyncMetadata] = useState<SyncMetadata>(EMPTY_SYNC_METADATA);

  const checkProxyHealth = useCallback(async () => {
    if (!isWeb) {
      if (mountedRef.current) setProxyStatus("n/a");
      return;
    }

    const seq = ++proxyCheckSeqRef.current;
    if (mountedRef.current) {
      setProxyStatus("checking");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROXY_HEALTH_TIMEOUT_MS);

    try {
      const response = await fetch(`${apiBaseUrl}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      if (!mountedRef.current || seq !== proxyCheckSeqRef.current) return;
      setProxyStatus(response.ok ? "online" : "offline");
    } catch {
      if (!mountedRef.current || seq !== proxyCheckSeqRef.current) return;
      setProxyStatus("offline");
    } finally {
      clearTimeout(timeoutId);
    }
  }, [apiBaseUrl, isWeb]);

  useEffect(() => {
    mountedRef.current = true;

    async function hydrate() {
      try {
        const [{ store, backend }, keyPresent] = await Promise.all([
          openGarminStore(),
          credentialStoreRef.current!.hasApiKey(),
        ]);

        storeRef.current = store;
        syncServiceRef.current = new GarminSyncService(clientRef.current!, store);

        const [dailyMetrics, activities, syncMetadata, samplePref] = await Promise.all([
          store.getDailyMetrics(),
          store.getActivities(),
          store.getSyncMetadata(),
          store.getMeta(SAMPLE_PREF_META_KEY),
        ]);

        if (!mountedRef.current) return;

        let initialSampleMode: boolean;
        if (samplePref === "true") {
          initialSampleMode = true;
        } else if (samplePref === "false") {
          initialSampleMode = false;
        } else {
          initialSampleMode =
            !keyPresent && dailyMetrics.length === 0 && activities.length === 0;
        }

        setStorageBackend(backend);
        setHasApiKey(keyPresent);
        setLiveDailyMetrics(dailyMetrics);
        setLiveActivities(activities);
        setLiveSyncMetadata(syncMetadata);
        setUseSampleDataState(initialSampleMode);
      } finally {
        if (mountedRef.current) {
          setIsHydrating(false);
        }
      }
    }

    void hydrate();
    if (isWeb) {
      void checkProxyHealth();
    }

    return () => {
      mountedRef.current = false;
    };
  }, [checkProxyHealth, isWeb]);

  const setSampleDataMode = useCallback(async (enabled: boolean) => {
    setUseSampleDataState(enabled);
    if (storeRef.current) {
      await storeRef.current.setMeta(SAMPLE_PREF_META_KEY, enabled ? "true" : "false");
    }
  }, []);

  const saveApiKey = useCallback(
    async (rawKey: string): Promise<{ ok: boolean; message: string }> => {
      const trimmed = rawKey.trim();
      if (!trimmed) {
        return {
          ok: false,
          message: "Please paste a valid Garmin Personal API key.",
        };
      }

      try {
        await credentialStoreRef.current!.setApiKey(trimmed);
        clientRef.current?.auth.clearCachedToken();
        if (mountedRef.current) {
          setHasApiKey(true);
          setAuthError(null);
        }
        return {
          ok: true,
          message: isWeb
            ? "API key saved in session memory."
            : "API key saved in device Secure Store.",
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : "Unable to store Garmin Personal API key.",
        };
      }
    },
    [isWeb]
  );

  const deleteApiKey = useCallback(async (): Promise<void> => {
    await credentialStoreRef.current!.deleteApiKey();
    clientRef.current?.auth.clearCachedToken();
    if (mountedRef.current) {
      setHasApiKey(false);
      setAuthError(null);
    }
  }, []);

  const reloadLiveDataFromStore = useCallback(async () => {
    const store = storeRef.current;
    if (!store) return;
    const [dailyMetrics, activities, syncMetadata] = await Promise.all([
      store.getDailyMetrics(),
      store.getActivities(),
      store.getSyncMetadata(),
    ]);
    if (!mountedRef.current) return;
    setLiveDailyMetrics(dailyMetrics);
    setLiveActivities(activities);
    setLiveSyncMetadata(syncMetadata);
  }, []);

  const syncNow = useCallback(
    async (options?: { forceFullRange?: boolean }): Promise<void> => {
      if (syncInFlightRef.current || !syncServiceRef.current || !storeRef.current) {
        return;
      }

      syncInFlightRef.current = true;
      if (mountedRef.current) {
        setIsSyncing(true);
        setAuthError(null);
        setSyncMessage(null);
        setSyncMessageTone(null);
      }

      try {
        const outcome = await syncServiceRef.current.syncNow({
          forceFullRange: options?.forceFullRange,
        });

        await reloadLiveDataFromStore();
        if (!mountedRef.current) return;

        setLastSyncOutcome(outcome);

        if (outcome.ok) {
          await setSampleDataMode(false);
          if (!mountedRef.current) return;

          if (outcome.partial) {
            setSyncMessageTone("warning");
            setSyncMessage(
              `Partial sync completed (${outcome.warnings.length} warning${outcome.warnings.length === 1 ? "" : "s"}); previously synced data was preserved.`
            );
          } else {
            setSyncMessageTone("success");
            setSyncMessage(
              `Synced ${outcome.dailyMetricsUpserted} daily records and ${outcome.activitiesUpserted} activities (${outcome.requestedStart} to ${outcome.requestedEnd}).`
            );
          }
        } else {
          const looksLikeNetworkFailure = outcome.warnings.some(isNetworkFailureText);
          if (isWeb && (looksLikeNetworkFailure || proxyStatus === "offline")) {
            void checkProxyHealth();
            setSyncMessageTone("error");
            setSyncMessage(
              `Sync failed — local CORS proxy unreachable at ${apiBaseUrl}. Run "npm run proxy" in mobile/ on 127.0.0.1:8787 and retry.`
            );
          } else {
            setSyncMessageTone("error");
            setSyncMessage(
              outcome.warnings.length > 0
                ? `Sync failed (${outcome.warnings[0]}). Previously synced data was preserved.`
                : "Sync failed. Previously synced data was preserved."
            );
          }
        }
      } catch (err) {
        if (!mountedRef.current) return;

        if (err instanceof GarminAuthError) {
          setAuthError(err.message);
          setSyncMessageTone("error");
          setSyncMessage(err.message);
        } else {
          const msg = err instanceof Error ? err.message : "Unexpected sync failure.";
          if (isWeb && isNetworkFailureText(msg)) {
            void checkProxyHealth();
            setSyncMessageTone("error");
            setSyncMessage(
              `Cannot reach local Garmin CORS proxy at ${apiBaseUrl}. Run "npm run proxy" in mobile/ on 127.0.0.1:8787.`
            );
          } else {
            setSyncMessageTone("error");
            setSyncMessage(msg);
          }
        }
      } finally {
        syncInFlightRef.current = false;
        if (mountedRef.current) {
          setIsSyncing(false);
        }
      }
    },
    [apiBaseUrl, checkProxyHealth, isWeb, proxyStatus, reloadLiveDataFromStore, setSampleDataMode]
  );

  const clearSyncBanner = useCallback(() => {
    setSyncMessage(null);
    setSyncMessageTone(null);
  }, []);

  const anchorDate = addDaysIso(formatIsoDateLocal(new Date()), -1);

  const sampleBundle = useMemo(() => buildSampleDataset(anchorDate), [anchorDate]);
  const sampleCoverage = useMemo(() => computeSampleCoverage(sampleBundle), [sampleBundle]);

  const snapshot = useMemo<DashboardSnapshot>(() => {
    if (useSampleData) {
      return buildDashboardSnapshot({
        mode: "sample",
        anchorDate: sampleBundle.anchorDate,
        dailyMetrics: sampleBundle.dailyMetrics,
        activities: sampleBundle.activities,
        dataset: sampleBundle.dataset,
        coverage: sampleCoverage,
        syncMetadata: {
          lastSyncAt: null,
          lastSuccessfulSyncAt: null,
          requestedStart: sampleCoverage.requestedStart,
          requestedEnd: sampleCoverage.requestedEnd,
          coverage: sampleCoverage,
          warnings: [],
        },
      });
    }

    return buildDashboardSnapshot({
      mode: "live",
      anchorDate,
      dailyMetrics: liveDailyMetrics,
      activities: liveActivities,
      coverage: liveSyncMetadata.coverage,
      syncMetadata: liveSyncMetadata,
    });
  }, [anchorDate, liveActivities, liveDailyMetrics, liveSyncMetadata, sampleBundle, sampleCoverage, useSampleData]);

  return {
    isHydrating,
    storageBackend,
    isWeb,
    apiBaseUrl,
    proxyStatus,
    useSampleData,
    hasApiKey,
    isSyncing,
    authError,
    syncMessage,
    syncMessageTone,
    lastSyncOutcome,
    liveSyncMetadata,
    snapshot,
    setSampleDataMode,
    saveApiKey,
    deleteApiKey,
    syncNow,
    recheckProxy: checkProxyHealth,
    clearSyncBanner,
  };
}
