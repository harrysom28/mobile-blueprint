import React, { useState } from "react";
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
import { Spacing, BorderRadius, BrandColors, Shadows } from "@/constants/theme";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Pool } from "@shared/schema";

const TABS = ["Active", "Upcoming", "My Pools"];

export default function PoolsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [activeTab, setActiveTab] = useState("Active");

  const { data: pools = [], isLoading, refetch, isRefetching } = useQuery<Pool[]>({
    queryKey: ["/api/pools"],
  });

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

  const renderPool = ({ item: pool }: { item: Pool }) => (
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
          <ThemedText style={styles.poolTitle}>{pool.title}</ThemedText>
          {pool.description ? (
            <ThemedText style={[styles.poolDescription, { color: theme.textSecondary }]} numberOfLines={1}>
              {pool.description}
            </ThemedText>
          ) : null}
        </View>
        <View style={[styles.timeBadge, { backgroundColor: BrandColors.accent }]}>
          <Feather name="clock" size={12} color="#FFFFFF" />
          <ThemedText style={styles.timeText}>{formatTimeRemaining(pool.deadline)}</ThemedText>
        </View>
      </View>

      <View style={styles.poolStats}>
        <View style={styles.statItem}>
          <Feather name="users" size={16} color={BrandColors.secondary} />
          <ThemedText style={styles.statValue}>{pool.participantCount}</ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>joined</ThemedText>
        </View>
        <View style={styles.statItem}>
          <Feather name="trending-up" size={16} color={BrandColors.primary} />
          <ThemedText style={styles.statValue}>{pool.totalOdds.toFixed(2)}x</ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>odds</ThemedText>
        </View>
        <View style={styles.statItem}>
          <Feather name="dollar-sign" size={16} color={BrandColors.accent} />
          <ThemedText style={styles.statValue}>${pool.minContribution}</ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>min</ThemedText>
        </View>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <ThemedText style={[styles.progressLabel, { color: theme.textSecondary }]}>Pool Progress</ThemedText>
          <ThemedText style={styles.progressAmount}>
            ${pool.currentAmount.toFixed(0)} / ${pool.targetAmount.toFixed(0)}
          </ThemedText>
        </View>
        <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: BrandColors.primary,
                width: `${Math.min((pool.currentAmount / pool.targetAmount) * 100, 100)}%`,
              },
            ]}
          />
        </View>
      </View>

      <Pressable
        style={[styles.joinButton, { backgroundColor: BrandColors.secondary }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          navigation.navigate("PoolDetail", { pool });
        }}
      >
        <ThemedText style={styles.joinButtonText}>Join Pool</ThemedText>
      </Pressable>
    </Card>
  );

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
          data={pools}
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
              <Feather name="users" size={48} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No pools available
              </ThemedText>
              <ThemedText style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                Be the first to create a community pool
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
    borderBottomColor: "rgba(0,0,0,0.05)",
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
    padding: Spacing.lg,
  },
  poolHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: Spacing.md,
  },
  poolInfo: {
    flex: 1,
    marginRight: Spacing.md,
  },
  poolTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  poolDescription: {
    fontSize: 13,
  },
  timeBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.xs,
    gap: 4,
  },
  timeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  poolStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
    marginBottom: Spacing.md,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  statValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  statLabel: {
    fontSize: 12,
  },
  progressSection: {
    marginBottom: Spacing.md,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  progressLabel: {
    fontSize: 12,
  },
  progressAmount: {
    fontSize: 13,
    fontWeight: "600",
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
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
