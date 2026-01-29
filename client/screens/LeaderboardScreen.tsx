import React, { useState } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import type { User } from "@shared/schema";

const TIMEFRAMES = ["Today", "Week", "Month", "All Time"];

export default function LeaderboardScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const { user: currentUser } = useAuthContext();
  const [timeframe, setTimeframe] = useState("Week");

  const { data: leaderboard = [], isLoading, refetch, isRefetching } = useQuery<User[]>({
    queryKey: ["/api/leaderboard", timeframe],
    queryFn: async () => {
      const baseUrl = getApiUrl();
      const url = new URL("/api/leaderboard", baseUrl);
      url.searchParams.set("timeframe", timeframe);
      const response = await fetch(url.toString(), {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch leaderboard");
      return await response.json();
    },
  });

  const getRankColor = (rank: number) => {
    if (rank === 1) return "#FFD700";
    if (rank === 2) return "#C0C0C0";
    if (rank === 3) return "#CD7F32";
    return theme.textSecondary;
  };

  const renderPodium = () => {
    const top3 = leaderboard.slice(0, 3);
    if (top3.length === 0) return null;

    return (
      <View style={styles.podiumContainer}>
        {top3.length >= 2 ? (
          <View style={[styles.podiumItem, styles.podiumSecond]}>
            <View style={[styles.rankBadge, { backgroundColor: "#C0C0C0" }]}>
              <ThemedText style={styles.rankNumber}>2</ThemedText>
            </View>
            <Avatar index={top3[1].avatarIndex} size={56} />
            <ThemedText style={styles.podiumName} numberOfLines={1}>{top3[1].displayName}</ThemedText>
            <ThemedText style={[styles.podiumRoi, { color: BrandColors.primary }]}>
              {top3[1].roi.toFixed(1)}%
            </ThemedText>
          </View>
        ) : null}

        {top3.length >= 1 ? (
          <View style={[styles.podiumItem, styles.podiumFirst]}>
            <Feather name="award" size={24} color="#FFD700" style={styles.crownIcon} />
            <View style={[styles.rankBadge, { backgroundColor: "#FFD700" }]}>
              <ThemedText style={styles.rankNumber}>1</ThemedText>
            </View>
            <Avatar index={top3[0].avatarIndex} size={72} />
            <ThemedText style={styles.podiumName} numberOfLines={1}>{top3[0].displayName}</ThemedText>
            <ThemedText style={[styles.podiumRoi, { color: BrandColors.primary }]}>
              {top3[0].roi.toFixed(1)}%
            </ThemedText>
          </View>
        ) : null}

        {top3.length >= 3 ? (
          <View style={[styles.podiumItem, styles.podiumThird]}>
            <View style={[styles.rankBadge, { backgroundColor: "#CD7F32" }]}>
              <ThemedText style={styles.rankNumber}>3</ThemedText>
            </View>
            <Avatar index={top3[2].avatarIndex} size={48} />
            <ThemedText style={styles.podiumName} numberOfLines={1}>{top3[2].displayName}</ThemedText>
            <ThemedText style={[styles.podiumRoi, { color: BrandColors.primary }]}>
              {top3[2].roi.toFixed(1)}%
            </ThemedText>
          </View>
        ) : null}
      </View>
    );
  };

  const renderRankItem = ({ item, index }: { item: User; index: number }) => {
    const rank = index + 1;
    if (rank <= 3) return null;

    const isCurrentUser = currentUser?.id === item.id;
    const winRate = item.totalBets > 0 ? Math.round((item.wonBets / item.totalBets) * 100) : 0;

    return (
      <Card
        style={[
          styles.rankCard,
          isCurrentUser && { borderWidth: 2, borderColor: BrandColors.primary },
        ]}
        elevation={1}
      >
        <View style={styles.rankLeft}>
          <ThemedText style={[styles.rankPosition, { color: theme.textSecondary }]}>
            {rank}
          </ThemedText>
          <Avatar index={item.avatarIndex} size={44} />
          <View style={styles.rankInfo}>
            <ThemedText style={styles.rankName}>{item.displayName}</ThemedText>
            <View style={styles.rankStats}>
              <ThemedText style={[styles.rankStat, { color: theme.textSecondary }]}>
                {winRate}% win
              </ThemedText>
              {item.currentStreak > 0 ? (
                <View style={styles.streakMini}>
                  <Feather name="zap" size={10} color={BrandColors.accent} />
                  <ThemedText style={[styles.streakMiniText, { color: BrandColors.accent }]}>
                    {item.currentStreak}
                  </ThemedText>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        <View style={styles.rankRight}>
          <ThemedText style={[styles.roiValue, { color: item.roi >= 0 ? BrandColors.primary : BrandColors.error }]}>
            {item.roi >= 0 ? "+" : ""}{item.roi.toFixed(1)}%
          </ThemedText>
          <ThemedText style={[styles.roiLabel, { color: theme.textSecondary }]}>ROI</ThemedText>
        </View>
      </Card>
    );
  };

  const currentUserRank = leaderboard.findIndex(u => u.id === currentUser?.id) + 1;

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.timeframeContainer, { paddingTop: headerHeight + Spacing.sm }]}>
        {TIMEFRAMES.map((tf) => (
          <Pressable
            key={tf}
            style={[
              styles.timeframePill,
              { backgroundColor: theme.backgroundSecondary },
              timeframe === tf && { backgroundColor: BrandColors.secondary },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setTimeframe(tf);
            }}
          >
            <ThemedText
              style={[
                styles.timeframeText,
                timeframe === tf && { color: "#FFFFFF" },
              ]}
            >
              {tf}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      {currentUserRank > 0 ? (
        <View style={[styles.yourRankCard, { backgroundColor: theme.backgroundSecondary }]}>
          <ThemedText style={[styles.yourRankLabel, { color: theme.textSecondary }]}>Your Rank</ThemedText>
          <ThemedText style={styles.yourRankValue}>#{currentUserRank}</ThemedText>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={leaderboard}
          renderItem={renderRankItem}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderPodium}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarHeight + Spacing.xl },
          ]}
          scrollIndicatorInsets={{ bottom: insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={BrandColors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name="award" size={48} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No rankings yet
              </ThemedText>
            </View>
          }
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  timeframeContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  timeframePill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  timeframeText: {
    fontSize: 13,
    fontWeight: "500",
  },
  yourRankCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  yourRankLabel: {
    fontSize: 14,
  },
  yourRankValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyContainer: {
    alignItems: "center",
    paddingTop: Spacing.xl * 3,
    gap: Spacing.md,
  },
  emptyText: {
    fontSize: 16,
  },
  podiumContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-end",
    paddingVertical: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  podiumItem: {
    alignItems: "center",
    width: 100,
  },
  podiumFirst: {
    marginBottom: 20,
  },
  podiumSecond: {
    marginBottom: 0,
  },
  podiumThird: {
    marginBottom: 0,
  },
  crownIcon: {
    marginBottom: Spacing.xs,
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  rankNumber: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  podiumName: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: Spacing.xs,
    textAlign: "center",
    width: "100%",
  },
  podiumRoi: {
    fontSize: 14,
    fontWeight: "700",
  },
  rankCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  rankLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
  },
  rankPosition: {
    fontSize: 16,
    fontWeight: "600",
    width: 24,
    textAlign: "center",
  },
  rankInfo: {
    flex: 1,
  },
  rankName: {
    fontSize: 15,
    fontWeight: "600",
  },
  rankStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: 2,
  },
  rankStat: {
    fontSize: 12,
  },
  streakMini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  streakMiniText: {
    fontSize: 11,
    fontWeight: "600",
  },
  rankRight: {
    alignItems: "flex-end",
  },
  roiValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  roiLabel: {
    fontSize: 11,
  },
});
