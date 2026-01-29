import React from "react";
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/utils/currency";
import type { BetSlipStackParamList } from "@/navigation/BetSlipStackNavigator";
import type { Bet, BetLeg, Match } from "@shared/schema";

type BetDetailRouteProp = RouteProp<BetSlipStackParamList, "BetDetail">;

type BetLegWithMatch = BetLeg & { match: Match; odds?: number };

type BetDetail = Bet & {
  legs: BetLegWithMatch[];
};

export default function BetDetailModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<BetSlipStackParamList>>();
  const route = useRoute<BetDetailRouteProp>();
  const { betId } = route.params;

  const { data: betDetail, isLoading } = useQuery<BetDetail>({
    queryKey: ["/api/bets/detail", betId],
    queryFn: async () => {
      const baseUrl = getApiUrl();
      const url = new URL(`/api/bets/detail/${betId}`, baseUrl);
      const response = await fetch(url.toString(), {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch bet details");
      return await response.json();
    },
  });

  const isWon = betDetail?.status === "won" || betDetail?.result === "won";
  const isLost = betDetail?.status === "lost" || betDetail?.result === "lost";
  const isPending = betDetail?.status === "pending";

  const formatTime = (dateString: string | Date) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    
    if (hours < 0) return "Live";
    if (hours < 24) return `${hours}h`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  if (isLoading) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      </ThemedView>
    );
  }

  if (!betDetail) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.emptyContainer}>
          <ThemedText style={styles.errorText}>Bet not found</ThemedText>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + Spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Bet Summary Card */}
        <Card elevation={2} style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <View style={styles.statusContainer}>
              <View style={[
                styles.statusDot,
                { backgroundColor: isPending ? BrandColors.accent : isWon ? BrandColors.primary : BrandColors.error }
              ]} />
              <ThemedText style={styles.statusText}>
                {isPending ? "Pending" : isWon ? "Won" : "Lost"}
              </ThemedText>
            </View>
            <ThemedText style={[styles.betDate, { color: theme.textSecondary }]}>
              {new Date(betDetail.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </ThemedText>
          </View>

          <View style={styles.summaryStats}>
            <View style={styles.statRow}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>Stake</ThemedText>
              <ThemedText style={styles.statValue}>{formatCurrency(betDetail.stake)}</ThemedText>
            </View>
            <View style={styles.statRow}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>Total Odds</ThemedText>
              <ThemedText style={styles.statValue}>{betDetail.totalOdds.toFixed(2)}x</ThemedText>
            </View>
            <View style={styles.statRow}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>Potential Win</ThemedText>
              <ThemedText style={[styles.statValue, { color: BrandColors.primary }]}>
                {formatCurrency(betDetail.potentialWin)}
              </ThemedText>
            </View>
            <View style={styles.statRow}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>Bet Code</ThemedText>
              <ThemedText style={[styles.statValue, { fontFamily: "monospace" }]}>{betDetail.id.slice(0, 8)}</ThemedText>
            </View>
          </View>

          {betDetail.aiRiskScore && (
            <View style={[styles.aiBadge, { backgroundColor: BrandColors.accent + "20" }]}>
              <Feather name="zap" size={14} color={BrandColors.accent} />
              <ThemedText style={[styles.aiText, { color: BrandColors.accent }]}>
                AI Risk: {betDetail.aiRiskScore}/100
              </ThemedText>
            </View>
          )}
        </Card>

        {/* Bet Legs */}
        <View style={styles.legsSection}>
          <ThemedText style={styles.sectionTitle}>Bet Legs ({betDetail.legs?.length || 0})</ThemedText>
          
          {betDetail.legs?.map((leg, index) => (
            <Card key={leg.id || index} elevation={1} style={styles.legCard}>
              <View style={styles.legHeader}>
                <View style={styles.legNumber}>
                  <ThemedText style={[styles.legNumberText, { color: "#FFFFFF" }]}>
                    {index + 1}
                  </ThemedText>
                </View>
                <View style={styles.legInfo}>
                  <ThemedText style={styles.matchTitle}>
                    {leg.match?.homeTeam} vs {leg.match?.awayTeam}
                  </ThemedText>
                  <ThemedText style={[styles.matchSport, { color: theme.textSecondary }]}>
                    {leg.match?.sport}
                  </ThemedText>
                </View>
                <View style={styles.legOdds}>
                  <ThemedText style={[styles.oddsValue, { color: BrandColors.primary }]}>
                    {(leg.odds || 0).toFixed(2)}x
                  </ThemedText>
                </View>
              </View>

              <View style={styles.selectionContainer}>
                <View style={[styles.selectionBadge, { backgroundColor: BrandColors.secondary }]}>
                  <ThemedText style={[styles.selectionText, { color: "#FFFFFF" }]}>
                    {leg.selection}
                  </ThemedText>
                </View>
              </View>

              {leg.match && (
                <View style={styles.matchDetails}>
                  <View style={styles.matchDetailRow}>
                    <Feather name="calendar" size={14} color={theme.textSecondary} />
                    <ThemedText style={[styles.matchDetailText, { color: theme.textSecondary }]}>
                      {formatTime(leg.match.startTime)}
                    </ThemedText>
                  </View>
                  {leg.match.league && (
                    <View style={styles.matchDetailRow}>
                      <Feather name="award" size={14} color={theme.textSecondary} />
                      <ThemedText style={[styles.matchDetailText, { color: theme.textSecondary }]}>
                        {leg.match.league}
                      </ThemedText>
                    </View>
                  )}
                </View>
              )}

              {leg.result && (
                <View style={[
                  styles.resultBadge,
                  { backgroundColor: leg.result === "won" ? BrandColors.primary + "20" : BrandColors.error + "20" }
                ]}>
                  <ThemedText style={[
                    styles.resultText,
                    { color: leg.result === "won" ? BrandColors.primary : BrandColors.error }
                  ]}>
                    {leg.result === "won" ? "✓ Won" : "✗ Lost"}
                  </ThemedText>
                </View>
              )}
            </Card>
          ))}
        </View>
      </ScrollView>

      {/* Close Button */}
      <Pressable
        style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          navigation.goBack();
        }}
      >
        <Feather name="x" size={24} color={theme.text} />
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  errorText: {
    fontSize: 16,
    color: BrandColors.error,
  },
  summaryCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusText: {
    fontSize: 16,
    fontWeight: "700",
  },
  betDate: {
    fontSize: 13,
  },
  summaryStats: {
    gap: Spacing.md,
  },
  statRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statLabel: {
    fontSize: 15,
  },
  statValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    gap: Spacing.xs,
    marginTop: Spacing.md,
  },
  aiText: {
    fontSize: 12,
    fontWeight: "600",
  },
  legsSection: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: Spacing.md,
  },
  legCard: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  legHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: Spacing.sm,
  },
  legNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  legNumberText: {
    fontSize: 12,
    fontWeight: "700",
  },
  legInfo: {
    flex: 1,
  },
  matchTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 2,
  },
  matchSport: {
    fontSize: 12,
  },
  legOdds: {
    marginLeft: Spacing.sm,
  },
  oddsValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  selectionContainer: {
    marginTop: Spacing.sm,
  },
  selectionBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  selectionText: {
    fontSize: 13,
    fontWeight: "600",
  },
  matchDetails: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  matchDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  matchDetailText: {
    fontSize: 12,
  },
  resultBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.sm,
  },
  resultText: {
    fontSize: 12,
    fontWeight: "600",
  },
  closeButton: {
    position: "absolute",
    top: Spacing.lg,
    right: Spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
});

