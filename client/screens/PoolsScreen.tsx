import React, { useState, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors, Shadows } from "@/constants/theme";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/utils/currency";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Pool } from "@shared/schema";

const TABS = ["Active", "Upcoming", "My Pools"];

export default function PoolsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuthContext();
  const [activeTab, setActiveTab] = useState("Active");

  // Fetch all pools (for Active and Upcoming tabs)
  const { data: allPools = [], isLoading: isLoadingAll, refetch: refetchAll, isRefetching: isRefetchingAll } = useQuery<Pool[]>({
    queryKey: ["/api/pools", "all"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/pools");
      if (!response.ok) throw new Error("Failed to fetch pools");
      return await response.json();
    },
    enabled: activeTab === "Active" || activeTab === "Upcoming",
  });

  // Fetch user's pools (for My Pools tab)
  const { data: myPools = [], isLoading: isLoadingMy, refetch: refetchMy, isRefetching: isRefetchingMy } = useQuery<Pool[]>({
    queryKey: ["/api/pools", "my", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const baseUrl = getApiUrl();
      const url = new URL("/api/pools", baseUrl);
      url.searchParams.set("userId", user.id);
      const response = await fetch(url.toString(), {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch my pools");
      return await response.json();
    },
    enabled: activeTab === "My Pools" && !!user?.id,
  });

  // Filter pools based on active tab
  const filteredPools = useMemo(() => {
    const now = new Date();
    
    if (activeTab === "Active") {
      // Active: status is "active", deadline hasn't passed, target not reached
      return allPools.filter(pool => {
        const deadline = new Date(pool.deadline);
        const isActive = pool.status === "active";
        const deadlineNotPassed = deadline > now;
        const targetNotReached = pool.currentAmount < pool.targetAmount;
        return isActive && deadlineNotPassed && targetNotReached;
      });
    } else if (activeTab === "Upcoming") {
      // Upcoming: status is "active", deadline is in the future, but could be target reached or not
      // This shows pools that are scheduled but may have reached target (locked but not settled)
      return allPools.filter(pool => {
        const deadline = new Date(pool.deadline);
        const isActive = pool.status === "active" || pool.status === "locked";
        const deadlineNotPassed = deadline > now;
        return isActive && deadlineNotPassed;
      });
    } else if (activeTab === "My Pools") {
      // My Pools: pools user created or contributed to
      return myPools;
    }
    
    return [];
  }, [activeTab, allPools, myPools]);

  const isLoading = activeTab === "My Pools" ? isLoadingMy : isLoadingAll;
  const isRefetching = activeTab === "My Pools" ? isRefetchingMy : isRefetchingAll;
  const refetch = activeTab === "My Pools" ? refetchMy : refetchAll;

  const formatTimeRemaining = (deadline: string | Date) => {
    const end = new Date(deadline);
    const now = new Date();
    const diff = end.getTime() - now.getTime();
    
    if (diff <= 0) return "Closed";
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
    return `${hours}h ${minutes}m`;
  };

  const renderPool = ({ item: pool }: { item: Pool }) => {
    const progressPercentage = Math.min((pool.currentAmount / pool.targetAmount) * 100, 100);
    const minContribution = pool.minContribution.toFixed(2);
    
    return (
    <Card
      style={styles.poolCard}
      elevation={1}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        navigation.navigate("PoolDetail", { pool });
      }}
    >
      <View style={styles.poolHeader}>
        <View style={styles.poolInfo}>
            <ThemedText style={styles.poolTitle} numberOfLines={1}>{pool.title}</ThemedText>
          {pool.description ? (
            <ThemedText style={[styles.poolDescription, { color: theme.textSecondary }]} numberOfLines={1}>
              {pool.description}
            </ThemedText>
          ) : null}
        </View>
        <View style={[styles.timeBadge, { backgroundColor: BrandColors.accent }]}>
          <ThemedText style={styles.timeText}>{formatTimeRemaining(pool.deadline)}</ThemedText>
        </View>
      </View>

      <View style={styles.poolStats}>
        <View style={styles.statItem}>
            <Feather name="users" size={14} color={theme.textSecondary} />
          <ThemedText style={styles.statValue}>{pool.participantCount}</ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>joined</ThemedText>
        </View>
        <View style={styles.statItem}>
            <Feather name="trending-up" size={14} color={BrandColors.primary} />
            <ThemedText style={[styles.statValue, { color: BrandColors.primary }]}>{pool.totalOdds.toFixed(2)}x</ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>odds</ThemedText>
        </View>
        <View style={styles.statItem}>
            <Feather name="trending-up" size={14} color={BrandColors.accent} />
            <ThemedText style={styles.statValue}>{formatCurrency(minContribution, 0)}</ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>min</ThemedText>
        </View>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <ThemedText style={styles.progressAmount}>
              {formatCurrency(pool.currentAmount, 0)} / {formatCurrency(pool.targetAmount, 0)}
            </ThemedText>
            <ThemedText style={[styles.progressPercentage, { color: theme.textSecondary }]}>
              {progressPercentage.toFixed(0)}%
          </ThemedText>
        </View>
        <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: BrandColors.primary,
                  width: `${progressPercentage}%`,
              },
            ]}
          />
        </View>
      </View>

      <Pressable
        style={[styles.joinButton, { backgroundColor: BrandColors.secondary }]}
          onPress={(e) => {
            e.stopPropagation();
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          navigation.navigate("PoolDetail", { pool });
        }}
      >
        <ThemedText style={styles.joinButtonText}>Join Pool</ThemedText>
      </Pressable>
    </Card>
  );
  };

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.tabsContainer, { paddingTop: headerHeight + Spacing.sm }]}>
        {TABS.map((tab) => (
          <Pressable
            key={tab}
            style={[
              styles.tab,
              activeTab === tab && { borderBottomColor: BrandColors.primary, borderBottomWidth: 2 },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab(tab);
            }}
          >
            <ThemedText
              style={[
                styles.tabText,
                { color: activeTab === tab ? BrandColors.primary : theme.textSecondary },
              ]}
            >
              {tab}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredPools}
          renderItem={renderPool}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarHeight + Spacing.xl + 80 },
          ]}
          scrollIndicatorInsets={{ bottom: insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={BrandColors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather 
                name={activeTab === "My Pools" ? "inbox" : "users"} 
                size={48} 
                color={theme.textSecondary} 
              />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                {activeTab === "Active" && "No active pools"}
                {activeTab === "Upcoming" && "No upcoming pools"}
                {activeTab === "My Pools" && "You haven't joined any pools yet"}
              </ThemedText>
              <ThemedText style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                {activeTab === "My Pools" 
                  ? "Join a pool to see it here"
                  : "Be the first to create a community pool"
                }
              </ThemedText>
            </View>
          }
        />
      )}

      <Pressable
        style={[styles.fab, Shadows.fab, { backgroundColor: BrandColors.secondary, bottom: tabBarHeight + Spacing.xl }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          navigation.navigate("CreatePool");
        }}
      >
        <Feather name="plus" size={24} color="#FFFFFF" />
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabsContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.05)",
  },
  tab: {
    paddingVertical: Spacing.md,
  },
  tabText: {
    fontSize: 15,
    fontWeight: "600",
  },
  listContent: {
    padding: Spacing.lg,
    gap: Spacing.md,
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
    fontSize: 18,
    fontWeight: "600",
  },
  emptySubtext: {
    fontSize: 14,
  },
  poolCard: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  poolHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: Spacing.sm,
  },
  poolInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  poolTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  poolDescription: {
    fontSize: 12,
    lineHeight: 16,
  },
  timeBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    minWidth: 60,
    justifyContent: "center",
  },
  timeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  poolStats: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
    marginBottom: Spacing.sm,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flex: 1,
    justifyContent: "center",
  },
  statValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  statLabel: {
    fontSize: 11,
  },
  progressSection: {
    marginBottom: Spacing.sm,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  progressAmount: {
    fontSize: 13,
    fontWeight: "700",
  },
  progressPercentage: {
    fontSize: 12,
    fontWeight: "500",
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  joinButton: {
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  joinButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  fab: {
    position: "absolute",
    right: Spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
});
