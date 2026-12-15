import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import type { GarminAppController } from "../../state/useGarminApp";
import type { StoreBackendKind } from "../../storage/storeTypes";
import { formatRelativeSyncTime } from "../dashboardModel";
import { getTonePalette, theme } from "../theme";

interface SyncSettingsScreenProps {
  app: GarminAppController;
}

function formatBackendLabel(backend: StoreBackendKind | null): string {
  if (backend === "sqlite") return "On-device SQLite";
  if (backend === "web-local") return "Browser local cache";
  if (backend === "memory") return "In-memory";
  return "Initializing...";
}

function formatIsoTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  return `${formatRelativeSyncTime(iso)} (${iso.slice(0, 16).replace("T", " ")} UTC)`;
}

export function SyncSettingsScreen({ app }: SyncSettingsScreenProps) {
  const [keyDraft, setKeyDraft] = useState("");
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(false);

  const {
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
    liveSyncMetadata,
    snapshot,
  } = app;

  const handleSaveKey = async () => {
    setIsSavingKey(true);
    setKeyFeedback(null);
    try {
      const result = await app.saveApiKey(keyDraft);
      setKeyFeedback(result);
      if (result.ok) {
        setKeyDraft("");
        setConfirmRemoveKey(false);
      }
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleConfirmDeleteKey = async () => {
    await app.deleteApiKey();
    setConfirmRemoveKey(false);
    setKeyFeedback({
      ok: true,
      message: "API key removed.",
    });
  };

  const coverage = liveSyncMetadata.coverage;
  const proxyPalette =
    proxyStatus === "online"
      ? theme.colors.push
      : proxyStatus === "offline"
        ? theme.colors.recover
        : theme.colors.cruise;

  const syncTonePalette =
    syncMessageTone === "success"
      ? theme.colors.push
      : syncMessageTone === "warning"
        ? theme.colors.cruise
        : syncMessageTone === "error"
          ? theme.colors.recover
          : theme.colors.neutral;

  const samplePalette = useSampleData ? theme.colors.cruise : theme.colors.push;

  return (
    <View style={styles.container}>
      {/* 1. Sample Data Mode */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.eyebrow}>DATA SOURCE</Text>
            <Text style={styles.cardTitle}>Sample Data Mode</Text>
          </View>
          <View
            style={[
              styles.badge,
              { backgroundColor: samplePalette.surface, borderColor: samplePalette.border },
            ]}
          >
            <Text style={[styles.badgeText, { color: samplePalette.text }]}>
              {useSampleData ? "ACTIVE" : "OFF · LIVE DATA"}
            </Text>
          </View>
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.bodyText}>
            Explore all Readiness, Conditioning, and Gap widgets offline using 28 days of
            deterministic multi-sport sample data.
          </Text>
          <Switch
            value={useSampleData}
            onValueChange={(val) => {
              void app.setSampleDataMode(val);
            }}
            accessibilityLabel="Toggle Sample Data Mode"
            trackColor={{ false: theme.colors.borderSubtle, true: theme.colors.accentBg }}
            thumbColor={theme.colors.textPrimary}
          />
        </View>
      </View>

      {/* 2. Garmin Personal API Key */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.eyebrow}>CREDENTIALS</Text>
            <Text style={styles.cardTitle}>Garmin Personal API Key</Text>
          </View>
          <View
            style={[
              styles.badge,
              hasApiKey
                ? {
                    backgroundColor: theme.colors.push.surface,
                    borderColor: theme.colors.push.border,
                  }
                : {
                    backgroundColor: theme.colors.neutral.surface,
                    borderColor: theme.colors.neutral.border,
                  },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: hasApiKey ? theme.colors.push.text : theme.colors.neutral.text },
              ]}
            >
              {!hasApiKey
                ? "Not configured"
                : isWeb
                  ? "Saved in session memory"
                  : "Saved in Secure Store"}
            </Text>
          </View>
        </View>

        <TextInput
          value={keyDraft}
          onChangeText={setKeyDraft}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Paste Garmin Personal API key"
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel="Garmin Personal API key input"
          style={styles.textInput}
        />

        {keyFeedback ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: keyFeedback.ok
                  ? theme.colors.push.surface
                  : theme.colors.recover.surface,
                borderColor: keyFeedback.ok
                  ? theme.colors.push.border
                  : theme.colors.recover.border,
              },
            ]}
          >
            <Text
              style={[
                styles.bannerText,
                {
                  color: keyFeedback.ok ? theme.colors.push.text : theme.colors.recover.text,
                },
              ]}
            >
              {keyFeedback.message}
            </Text>
          </View>
        ) : null}

        <View style={styles.buttonRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hasApiKey ? "Replace API Key" : "Save API Key"}
            disabled={isSavingKey}
            onPress={() => void handleSaveKey()}
            style={({ pressed }) => [
              styles.primaryButton,
              isSavingKey && styles.disabledButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>
              {isSavingKey ? "Saving..." : hasApiKey ? "Replace Key" : "Save Key"}
            </Text>
          </Pressable>

          {hasApiKey && !confirmRemoveKey ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove API Key"
              onPress={() => setConfirmRemoveKey(true)}
              style={({ pressed }) => [styles.dangerOutlineButton, pressed && styles.pressed]}
            >
              <Text style={styles.dangerOutlineButtonText}>Remove Key</Text>
            </Pressable>
          ) : null}
        </View>

        {hasApiKey && confirmRemoveKey ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>
              Remove the saved API key? Live syncing will require re-entering a key.
            </Text>
            <View style={styles.buttonRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm Remove Key"
                onPress={() => void handleConfirmDeleteKey()}
                style={({ pressed }) => [styles.dangerSolidButton, pressed && styles.pressed]}
              >
                <Text style={styles.dangerSolidButtonText}>Confirm Remove</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel Remove Key"
                onPress={() => setConfirmRemoveKey(false)}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {isWeb ? (
          <Text style={styles.noteText}>
            Web security note: your API key is held in session memory only (never written to
            browser localStorage) and requests route through the local CORS proxy ({apiBaseUrl}).
          </Text>
        ) : null}
      </View>

      {/* 3. Sync Now */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.eyebrow}>GARMIN SYNC</Text>
            <Text style={styles.cardTitle}>Sync Now</Text>
          </View>
          {isWeb ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: proxyPalette.surface, borderColor: proxyPalette.border },
              ]}
            >
              <Text style={[styles.badgeText, { color: proxyPalette.text }]}>
                Proxy:{" "}
                {proxyStatus === "online"
                  ? "Online"
                  : proxyStatus === "offline"
                    ? "Offline"
                    : "Checking"}
              </Text>
            </View>
          ) : null}
        </View>

        {isWeb ? (
          <View style={styles.proxyBox}>
            <View style={styles.proxyRow}>
              <Text style={styles.proxyLabel}>Local CORS Proxy (127.0.0.1:8787)</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Recheck local CORS proxy"
                onPress={() => void app.recheckProxy()}
                style={({ pressed }) => [styles.smallSecondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.smallSecondaryButtonText}>Recheck</Text>
              </Pressable>
            </View>
            {proxyStatus === "offline" ? (
              <Text style={styles.proxyWarningText}>
                Proxy unreachable. Start it in a terminal with "npm run proxy" inside mobile/
                before syncing from Expo Web.
              </Text>
            ) : null}
          </View>
        ) : null}

        {authError ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: theme.colors.recover.surface,
                borderColor: theme.colors.recover.border,
              },
            ]}
          >
            <Text style={[styles.bannerText, { color: theme.colors.recover.text }]}>
              Authentication required: {authError}
            </Text>
          </View>
        ) : null}

        {syncMessage && syncMessage !== authError ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: syncTonePalette.surface,
                borderColor: syncTonePalette.border,
              },
            ]}
          >
            <Text style={[styles.bannerText, { color: syncTonePalette.text }]}>{syncMessage}</Text>
          </View>
        ) : null}

        <View style={styles.buttonRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sync now"
            disabled={isSyncing}
            onPress={() => void app.syncNow()}
            style={({ pressed }) => [
              styles.primaryButton,
              isSyncing && styles.disabledButton,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.inlineSpinnerRow}>
              {isSyncing ? (
                <ActivityIndicator size="small" color={theme.colors.accentButtonText} />
              ) : null}
              <Text style={styles.primaryButtonText}>{isSyncing ? "Syncing..." : "Sync now"}</Text>
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Full 28-day resync"
            disabled={isSyncing}
            onPress={() => void app.syncNow({ forceFullRange: true })}
            style={({ pressed }) => [
              styles.secondaryButton,
              isSyncing && styles.disabledButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>Full 28-day resync</Text>
          </Pressable>
        </View>
      </View>

      {/* 4. Sync Status & 28-Day Coverage */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.eyebrow}>CACHE & COVERAGE</Text>
            <Text style={styles.cardTitle}>Sync Status & 28-Day Coverage</Text>
          </View>
          {snapshot.isStale ? (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: theme.colors.cruise.surface,
                  borderColor: theme.colors.cruise.border,
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: theme.colors.cruise.text }]}>
                Stale (2+ days behind)
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.metaRows}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Storage Backend</Text>
            <Text style={styles.metaValue}>{formatBackendLabel(storageBackend)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Last Sync Attempt</Text>
            <Text style={styles.metaValue}>{formatIsoTimestamp(liveSyncMetadata.lastSyncAt)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Last Successful Sync</Text>
            <Text style={styles.metaValue}>
              {formatIsoTimestamp(liveSyncMetadata.lastSuccessfulSyncAt)}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Requested Range</Text>
            <Text style={styles.metaValue}>
              {liveSyncMetadata.requestedStart && liveSyncMetadata.requestedEnd
                ? `${liveSyncMetadata.requestedStart} to ${liveSyncMetadata.requestedEnd}`
                : "—"}
            </Text>
          </View>
        </View>

        {coverage ? (
          <View style={styles.coverageSection}>
            <Text style={styles.coverageHeading}>
              28-Day Coverage ({coverage.requestedStart} to {coverage.requestedEnd})
            </Text>
            <View style={styles.coverageGrid}>
              {[
                { label: "Daily Metrics", value: `${coverage.dailyMetricDays} d` },
                { label: "Sleep", value: `${coverage.sleepDays} d` },
                { label: "HRV", value: `${coverage.hrvDays} d` },
                { label: "Resting HR", value: `${coverage.rhrDays} d` },
                { label: "Stress", value: `${coverage.stressDays} d` },
                { label: "Body Battery", value: `${coverage.bodyBatteryDays} d` },
                { label: "Activities", value: `${coverage.activityCount}` },
                { label: "Road Runs", value: `${coverage.sportCounts.road_run}` },
                { label: "Trail Runs", value: `${coverage.sportCounts.trail_run}` },
                { label: "Strength", value: `${coverage.sportCounts.strength}` },
                { label: "Other", value: `${coverage.sportCounts.other}` },
              ].map((item) => (
                <View key={item.label} style={styles.coverageCell}>
                  <Text style={styles.coverageLabel}>{item.label}</Text>
                  <Text style={styles.coverageValue}>{item.value}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <Text style={styles.noteText}>
            No live sync coverage recorded yet. Run a sync or switch on Sample Data Mode to
            preview.
          </Text>
        )}

        {liveSyncMetadata.warnings.length > 0 ? (
          <View style={styles.warningsBox}>
            <Text style={styles.warningsTitle}>
              Persisted Sync Warnings ({liveSyncMetadata.warnings.length})
            </Text>
            {liveSyncMetadata.warnings.map((warning, idx) => (
              <Text key={`warn-${idx}`} style={styles.warningLine}>
                • {warning}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.lg,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  cardTitleGroup: {
    gap: 2,
    flexShrink: 1,
  },
  eyebrow: {
    ...theme.typography.eyebrow,
    color: theme.colors.accent,
  },
  cardTitle: {
    ...theme.typography.cardTitle,
    color: theme.colors.textPrimary,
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
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.md,
  },
  bodyText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    flex: 1,
  },
  textInput: {
    minHeight: 44,
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    color: theme.colors.textPrimary,
    fontSize: 14,
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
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
    backgroundColor: theme.colors.cardElevated,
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
  smallSecondaryButton: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 6,
    minHeight: 36,
    justifyContent: "center",
  },
  smallSecondaryButtonText: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  dangerOutlineButton: {
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.recover.border,
    backgroundColor: theme.colors.recover.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  dangerOutlineButtonText: {
    color: theme.colors.recover.text,
    fontSize: 14,
    fontWeight: "700",
  },
  dangerSolidButton: {
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.recover.solid,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  dangerSolidButtonText: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  disabledButton: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.85,
  },
  inlineSpinnerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  confirmBox: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.recover.border,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  confirmText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  banner: {
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  bannerText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "600",
  },
  noteText: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  proxyBox: {
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  proxyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  proxyLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.textSecondary,
  },
  proxyWarningText: {
    ...theme.typography.caption,
    color: theme.colors.cruise.text,
  },
  metaRows: {
    gap: theme.spacing.sm,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: theme.spacing.sm,
  },
  metaLabel: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  coverageSection: {
    gap: theme.spacing.sm,
  },
  coverageHeading: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  coverageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  coverageCell: {
    minWidth: 96,
    flexGrow: 1,
    backgroundColor: theme.colors.cardElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: 2,
  },
  coverageLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  coverageValue: {
    ...theme.typography.metricValue,
    color: theme.colors.textPrimary,
  },
  warningsBox: {
    backgroundColor: theme.colors.cruise.surface,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.cruise.border,
    padding: theme.spacing.md,
    gap: 4,
  },
  warningsTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.cruise.text,
  },
  warningLine: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
});
