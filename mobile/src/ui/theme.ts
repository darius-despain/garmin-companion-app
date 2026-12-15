import type { TextStyle } from "react-native";

export type SemanticTone = "push" | "cruise" | "recover" | "neutral";

export interface TonePalette {
  solid: string;
  text: string;
  surface: string;
  border: string;
}

export const theme = {
  colors: {
    bg: "#0B1120",
    card: "#111C30",
    cardElevated: "#17253D",
    border: "#1E293B",
    borderSubtle: "#26354D",
    textPrimary: "#F8FAFC",
    textSecondary: "#CBD5E1",
    textMuted: "#94A3B8",
    accent: "#38BDF8",
    accentBg: "#0284C7",
    accentButtonText: "#0B1120",
    accentSurface: "rgba(56, 189, 248, 0.14)",
    accentBorder: "rgba(56, 189, 248, 0.36)",
    push: {
      solid: "#10B981",
      text: "#34D399",
      surface: "rgba(16, 185, 129, 0.14)",
      border: "rgba(52, 211, 153, 0.36)",
    },
    cruise: {
      solid: "#F59E0B",
      text: "#FBBF24",
      surface: "rgba(245, 158, 11, 0.14)",
      border: "rgba(251, 191, 36, 0.36)",
    },
    recover: {
      solid: "#F43F5E",
      text: "#FB7185",
      surface: "rgba(244, 63, 94, 0.14)",
      border: "rgba(251, 113, 133, 0.36)",
    },
    neutral: {
      solid: "#94A3B8",
      text: "#CBD5E1",
      surface: "rgba(148, 163, 184, 0.14)",
      border: "rgba(148, 163, 184, 0.30)",
    },
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    pill: 999,
  },
  typography: {
    eyebrow: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1.1,
      textTransform: "uppercase",
    } satisfies TextStyle,
    title: {
      fontSize: 22,
      fontWeight: "700",
      letterSpacing: -0.3,
    } satisfies TextStyle,
    cardTitle: {
      fontSize: 16,
      fontWeight: "700",
    } satisfies TextStyle,
    body: {
      fontSize: 14,
      lineHeight: 20,
    } satisfies TextStyle,
    caption: {
      fontSize: 12,
      lineHeight: 17,
    } satisfies TextStyle,
    metricHero: {
      fontSize: 42,
      fontWeight: "800",
      letterSpacing: -1,
      fontVariant: ["tabular-nums"],
    } satisfies TextStyle,
    metricValue: {
      fontSize: 16,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    } satisfies TextStyle,
    badge: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.7,
      textTransform: "uppercase",
    } satisfies TextStyle,
  },
} as const;

export function getTonePalette(tone: SemanticTone | "unavailable"): TonePalette {
  if (tone === "push") return theme.colors.push;
  if (tone === "cruise") return theme.colors.cruise;
  if (tone === "recover") return theme.colors.recover;
  return theme.colors.neutral;
}
