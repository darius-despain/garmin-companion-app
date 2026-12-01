import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StatusBar as RNStatusBar,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useGarminApp } from "../state/useGarminApp";
import { ConditioningTrendCard } from "./components/ConditioningTrendCard";
import { GapDiagnosisCard } from "./components/GapDiagnosisCard";
import { ReadinessCard } from "./components/ReadinessCard";
import { RecentActivitiesCard } from "./components/RecentActivitiesCard";
import { SyncSettingsScreen } from "./components/SyncSettingsScreen";
import { formatRelativeSyncTime, type SportFilter } from "./dashboardModel";
import { theme } from "./theme";

type AppTab = "dashboard" | "activities" | "settings";

const TABS: Array<{ key: AppTab; label: string; shortLabel: string }> = [
  { key: "dashboard", label: "Dashboard", shortLabel: "Dashboard" },
  { key: "activities", label: "Activities", shortLabel: "Activities" },
  { key: "settings", label: "Sync & Settings", shortLabel: "Sync & Settings" },
];

export default function GarminCompanionApp() {
  const app = useGarminApp();
  const { width } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const [selectedSport, setSelectedSport] = useState<SportFilter>("all");

  const isDesktop = width >= 768;
  const isWideDashboard = width >= 900;

  const topSafePadding =
    Platform.OS === "ios"
      ? 50
      : Platform.OS === "android"
        ? (RNStatusBar.currentHeight ?? 28) + 6
        : 0;
  const bottomTabPadding = Platform.OS === "ios" ? 20 : 0;

  const { snapshot, useSampleData, isSyncing, liveSyncMetadata, authError } = app;

  const liveStatusBanner = (() => {
    if (useSampleData) return null;
    if (authError) {
      return {
        tone: theme.colors.recover,
        text: "API key rejected or expired. Update your key in Sync & Settings.",
        ctaLabel: "Fix Key",
      };
    }
    if (!snapshot.hasAnyData) {
      return {
        tone: theme.colors.neutral,
        text: "Live mode is active, but no Garmin data has been synced yet.",
        ctaLabel: "Sync & Settings",
      };
    }
    if (snapshot.isStale) {
      return {
        tone: theme.colors.cruise,
        text: `Cached data is stale (latest day ${snapshot.latestDailyDate}, target ${snapshot.anchorDate}).`,
        ctaLabel: "Sync Now",
      };
    }
    if (liveSyncMetadata.warnings.length > 0) {
      return {
        tone: theme.colors.cruise,
        text: `Last sync had ${liveSyncMetadata.warnings.length} partial warning(s); cached data preserved.`,
        ctaLabel: "Details",
      };
    }
    return null;
  })();

  const renderCoverageSummaryBar = () => {
    const cov = snapshot.coverage;
    const syncLabel = useSampleData
      ? "Sample 28d dataset"
      : liveSyncMetadata.lastSuccessfulSyncAt
        ? `Last synced ${formatRelativeSyncTime(liveSyncMetadata.lastSuccessfulSyncAt)}`
        : "No live sync yet";

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open Sync & Settings coverage details"
        onPress={() => setActiveTab("settings")}
        style={({ pressed }) => [styles.coverageBar, pressed && styles.pressed]}
      >
        <View style={styles.coverageBarLeft}>
          <Text style={styles.coverageBarTitle}>28-Day Coverage & Sync Status</Text>
          <Text style={styles.coverageBarMeta}>
            {cov
              ? `${cov.dailyMetricDays} daily · ${cov.sleepDays} sleep · ${cov.hrvDays} HRV · ${cov.activityCount} activities`
              : "No cached coverage yet"}{" "}
            · {syncLabel}
          </Text>
        </View>
        <Text style={styles.coverageBarAction}>Manage →</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { paddingTop: topSafePadding }]}>
      <StatusBar style="light" />

      <View style={[styles.shell, isDesktop && styles.shellDesktop]}>
        {/* Top Header */}
        <View style={[styles.header, isDesktop && styles.headerDesktop]}>
          <View style={styles.brandRow}>
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandTitle}>Garmin Companion</Text>
              <Text style={styles.brandSubtitle}>
                {useSampleData
                  ? `Sample Mode · ${snapshot.anchorDate}`
                  : snapshot.hasAnyData
                    ? `Live Cache · ${snapshot.anchorDate}`
                    : "Live Mode · Not Synced"}
              </Text>
            </View>

            {!isDesktop ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  useSampleData ? "Switch to Live mode" : "Switch to Sample Data mode"
                }
                onPress={() => void app.setSampleDataMode(!useSampleData)}
                style={({ pressed }) => [
                  styles.modePill,
                  useSampleData ? styles.modePillSample : styles.modePillLive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.modePillText,
                    {
                      color: useSampleData
                        ? theme.colors.cruise.text
                        : theme.colors.push.text,
                    },
                  ]}
                >
                  {useSampleData ? "Sample" : "Live"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {isDesktop ? (
            <View style={styles.desktopNavRow}>
              <View style={styles.segmentedNav}>
                {TABS.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setActiveTab(tab.key)}
                      style={({ pressed }) => [
                        styles.segmentedTab,
                        active && styles.segmentedTabActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentedTabText,
                          active && styles.segmentedTabTextActive,
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.desktopQuickActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    useSampleData ? "Switch to Live data" : "Enable Sample Data"
                  }
                  onPress={() => void app.setSampleDataMode(!useSampleData)}
                  style={({ pressed }) => [
                    styles.modePill,
                    useSampleData ? styles.modePillSample : styles.modePillLive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.modePillText,
                      {
                        color: useSampleData
                          ? theme.colors.cruise.text
                          : theme.colors.push.text,
                      },
                    ]}
                  >
                    {useSampleData ? "Sample Data: ON" : "Live Mode"}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Sync Garmin data"
                  disabled={isSyncing}
                  onPress={() => {
                    if (app.hasApiKey) {
                      void app.syncNow();
                    } else {
                      setActiveTab("settings");
                    }
                  }}
                  style={({ pressed }) => [
                    styles.quickSyncButton,
                    isSyncing && styles.disabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.quickSyncButtonText}>
                    {isSyncing ? "Syncing..." : app.hasApiKey ? "Sync" : "Setup Sync"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        {/* Persistent Sample Data Banner */}
        {useSampleData && !app.isHydrating ? (
          <View style={[styles.sampleBanner, isDesktop && styles.bannerDesktop]}>
            <View style={styles.bannerCopy}>
              <Text style={styles.sampleBannerTitle}>Sample Data Mode Active</Text>
              <Text style={styles.sampleBannerSub}>
                Viewing 28 days of offline sample wellness & workout data.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch to Live"
              onPress={() => void app.setSampleDataMode(false)}
              style={({ pressed }) => [styles.sampleSwitchButton, pressed && styles.pressed]}
            >
              <Text style={styles.sampleSwitchButtonText}>Switch to Live</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Subtle Live Status Strip */}
        {liveStatusBanner && !app.isHydrating ? (
          <View
            style={[
              styles.liveStrip,
              isDesktop && styles.bannerDesktop,
              {
                backgroundColor: liveStatusBanner.tone.surface,
                borderColor: liveStatusBanner.tone.border,
              },
            ]}
          >
            <Text style={[styles.liveStripText, { color: liveStatusBanner.tone.text }]}>
              {liveStatusBanner.text}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={liveStatusBanner.ctaLabel}
              onPress={() => {
                if (liveStatusBanner.ctaLabel === "Sync Now" && app.hasApiKey) {
                  void app.syncNow();
                } else {
                  setActiveTab("settings");
                }
              }}
              style={({ pressed }) => [styles.liveStripButton, pressed && styles.pressed]}
            >
              <Text style={styles.liveStripButtonText}>{liveStatusBanner.ctaLabel}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Main Scrollable Content */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            isDesktop ? styles.scrollContentDesktop : styles.scrollContentMobile,
          ]}
        >
          {app.isHydrating ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={theme.colors.accent} />
              <Text style={styles.loadingText}>Loading Garmin Companion...</Text>
            </View>
          ) : activeTab === "dashboard" ? (
            <View style={styles.stack}>
              {isWideDashboard ? (
                <View style={styles.twoColRow}>
                  <View style={styles.col}>
                    <ReadinessCard
                      snapshot={snapshot}
                      onEnableSampleData={() => void app.setSampleDataMode(true)}
                      onOpenSyncSettings={() => setActiveTab("settings")}
                    />
                  </View>
                  <View style={styles.col}>
                    <GapDiagnosisCard snapshot={snapshot} />
                  </View>
                </View>
              ) : (
                <>
                  <ReadinessCard
                    snapshot={snapshot}
                    onEnableSampleData={() => void app.setSampleDataMode(true)}
                    onOpenSyncSettings={() => setActiveTab("settings")}
                  />
                  <GapDiagnosisCard snapshot={snapshot} />
                </>
              )}

              <ConditioningTrendCard snapshot={snapshot} isWide={isDesktop} />

              <RecentActivitiesCard
                activities={snapshot.sortedActivities}
                sportCounts={snapshot.sportCounts}
                selectedSport={selectedSport}
                onSelectSport={setSelectedSport}
                hasAnyData={snapshot.hasAnyData}
                maxItems={6}
                onViewAll={() => setActiveTab("activities")}
              />

              {renderCoverageSummaryBar()}
            </View>
          ) : activeTab === "activities" ? (
            <RecentActivitiesCard
              activities={snapshot.sortedActivities}
              sportCounts={snapshot.sportCounts}
              selectedSport={selectedSport}
              onSelectSport={setSelectedSport}
              hasAnyData={snapshot.hasAnyData}
            />
          ) : (
            <SyncSettingsScreen app={app} />
          )}
        </ScrollView>
      </View>

      {/* Mobile Sticky Bottom Tab Bar */}
      {!isDesktop ? (
        <View style={[styles.bottomTabBar, { paddingBottom: bottomTabPadding }]}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={tab.label}
                onPress={() => setActiveTab(tab.key)}
                style={({ pressed }) => [
                  styles.bottomTabItem,
                  active && styles.bottomTabItemActive,
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.bottomTabIndicator,
                    active && styles.bottomTabIndicatorActive,
                  ]}
                />
                <Text
                  style={[styles.bottomTabLabel, active && styles.bottomTabLabelActive]}
                  numberOfLines={1}
                >
                  {tab.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  shell: {
    flex: 1,
    width: "100%",
  },
  shellDesktop: {
    maxWidth: 1120,
    alignSelf: "center",
    paddingHorizontal: theme.spacing.xl,
  },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: theme.spacing.md,
  },
  headerDesktop: {
    paddingHorizontal: 0,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
  },
  brandRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  brandTextWrap: {
    gap: 2,
  },
  brandTitle: {
    ...theme.typography.title,
    color: theme.colors.textPrimary,
  },
  brandSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  desktopNavRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.md,
  },
  segmentedNav: {
    flexDirection: "row",
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 4,
    gap: 4,
  },
  segmentedTab: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    borderRadius: theme.radius.pill,
    minHeight: 38,
    justifyContent: "center",
  },
  segmentedTabActive: {
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
  },
  segmentedTabText: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.textMuted,
  },
  segmentedTabTextActive: {
    color: theme.colors.textPrimary,
    fontWeight: "700",
  },
  desktopQuickActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  modePill: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: "center",
  },
  modePillSample: {
    backgroundColor: theme.colors.cruise.surface,
    borderColor: theme.colors.cruise.border,
  },
  modePillLive: {
    backgroundColor: theme.colors.push.surface,
    borderColor: theme.colors.push.border,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  quickSyncButton: {
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radius.pill,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  quickSyncButtonText: {
    color: theme.colors.accentButtonText,
    fontSize: 12,
    fontWeight: "700",
  },
  sampleBanner: {
    marginHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.md,
    backgroundColor: theme.colors.cruise.surface,
    borderColor: theme.colors.cruise.border,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  bannerCopy: {
    flex: 1,
    minWidth: 180,
    gap: 2,
  },
  sampleBannerTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.cruise.text,
  },
  sampleBannerSub: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  sampleSwitchButton: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.cruise.border,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  sampleSwitchButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  liveStrip: {
    marginHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.md,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  liveStripText: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
    minWidth: 180,
  },
  liveStripButton: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 6,
    minHeight: 34,
    justifyContent: "center",
  },
  liveStripButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
  },
  scrollContentDesktop: {
    paddingHorizontal: 0,
  },
  scrollContentMobile: {
    paddingBottom: theme.spacing.xl,
  },
  bannerDesktop: {
    marginHorizontal: 0,
  },
  loadingCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.xxl,
    alignItems: "center",
    gap: theme.spacing.md,
  },
  loadingText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  stack: {
    gap: theme.spacing.lg,
  },
  twoColRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: theme.spacing.lg,
  },
  col: {
    flex: 1,
  },
  coverageBar: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: theme.spacing.sm,
  },
  coverageBarLeft: {
    flex: 1,
    minWidth: 200,
    gap: 2,
  },
  coverageBarTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  coverageBarMeta: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  coverageBarAction: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.accent,
  },
  bottomTabBar: {
    flexDirection: "row",
    backgroundColor: theme.colors.card,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    minHeight: 56,
  },
  bottomTabItem: {
    flex: 1,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.spacing.xs,
    gap: 4,
  },
  bottomTabItemActive: {
    backgroundColor: theme.colors.cardElevated,
  },
  bottomTabIndicator: {
    width: 28,
    height: 3,
    borderRadius: theme.radius.pill,
    backgroundColor: "transparent",
  },
  bottomTabIndicatorActive: {
    backgroundColor: theme.colors.accent,
  },
  bottomTabLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.textMuted,
  },
  bottomTabLabelActive: {
    color: theme.colors.textPrimary,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.84,
  },
  disabled: {
    opacity: 0.6,
  },
});
