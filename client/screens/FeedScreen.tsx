import React from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, queryClient } from "@/lib/query-client";
import type { Post, User, Bet, Pool } from "@shared/schema";

type FeedPost = Post & { user: User; bet?: Bet | null; pool?: Pool | null };

export default function FeedScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();

  const { data: posts = [], isLoading, refetch, isRefetching } = useQuery<FeedPost[]>({
    queryKey: ["/api/feed"],
  });

  const likeMutation = useMutation({
    mutationFn: async (postId: string) => {
      await apiRequest("POST", `/api/posts/${postId}/like`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
    },
  });

  const handleLike = (postId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    likeMutation.mutate(postId);
  };

  const formatTimeAgo = (dateString: string | Date) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  const getPostTypeLabel = (type: string) => {
    switch (type) {
      case "bet_slip": return "shared a bet slip";
      case "pool_invite": return "created a pool";
      case "win_card": return "won a bet!";
      default: return "posted";
    }
  };

  const renderPost = ({ item: post }: { item: FeedPost }) => (
    <Card style={styles.postCard} elevation={1}>
      <View style={styles.postHeader}>
        <View style={styles.userInfo}>
          <Avatar index={post.user.avatarIndex} size={40} />
          <View style={styles.userDetails}>
            <ThemedText style={styles.userName}>{post.user.displayName}</ThemedText>
            <ThemedText style={[styles.postMeta, { color: theme.textSecondary }]}>
              {getPostTypeLabel(post.type)} {formatTimeAgo(post.createdAt)}
            </ThemedText>
          </View>
        </View>
        <Pressable style={styles.followButton}>
          <Feather name="user-plus" size={18} color={BrandColors.secondary} />
        </Pressable>
      </View>

      {post.type === "bet_slip" && post.bet ? (
        <View style={[styles.betSlipPreview, { backgroundColor: theme.backgroundSecondary }]}>
          <View style={styles.betSlipHeader}>
            <ThemedText style={styles.betSlipTitle}>Bet Slip</ThemedText>
            <View style={[styles.statusBadge, { backgroundColor: post.bet.status === "pending" ? BrandColors.accent : BrandColors.primary }]}>
              <ThemedText style={styles.statusText}>
                {post.bet.status === "pending" ? "Pending" : post.bet.status}
              </ThemedText>
            </View>
          </View>
          <View style={styles.betSlipDetails}>
            <View style={styles.betSlipRow}>
              <ThemedText style={[styles.betSlipLabel, { color: theme.textSecondary }]}>Odds</ThemedText>
              <ThemedText style={styles.betSlipValue}>{post.bet.totalOdds.toFixed(2)}</ThemedText>
            </View>
            <View style={styles.betSlipRow}>
              <ThemedText style={[styles.betSlipLabel, { color: theme.textSecondary }]}>Stake</ThemedText>
              <ThemedText style={styles.betSlipValue}>${post.bet.stake.toFixed(2)}</ThemedText>
            </View>
            <View style={styles.betSlipRow}>
              <ThemedText style={[styles.betSlipLabel, { color: theme.textSecondary }]}>Potential Win</ThemedText>
              <ThemedText style={[styles.betSlipValue, { color: BrandColors.primary }]}>
                ${post.bet.potentialWin.toFixed(2)}
              </ThemedText>
            </View>
          </View>
          {post.bet.aiRiskScore ? (
            <View style={styles.aiIndicator}>
              <Feather name="cpu" size={14} color={BrandColors.secondary} />
              <ThemedText style={[styles.aiText, { color: BrandColors.secondary }]}>
                AI Risk: {post.bet.aiRiskScore}/100 - {post.bet.aiWinRange}
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}

      {post.type === "pool_invite" && post.pool ? (
        <View style={[styles.poolPreview, { backgroundColor: theme.backgroundSecondary }]}>
          <View style={styles.poolHeader}>
            <ThemedText style={styles.poolTitle}>{post.pool.title}</ThemedText>
            <View style={[styles.poolBadge, { backgroundColor: BrandColors.secondary }]}>
              <Feather name="users" size={12} color="#FFFFFF" />
              <ThemedText style={styles.poolBadgeText}>{post.pool.participantCount}</ThemedText>
            </View>
          </View>
          <View style={styles.poolProgress}>
            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  { 
                    backgroundColor: BrandColors.primary,
                    width: `${Math.min((post.pool.currentAmount / post.pool.targetAmount) * 100, 100)}%` 
                  },
                ]}
              />
            </View>
            <ThemedText style={[styles.poolAmount, { color: theme.textSecondary }]}>
              ${post.pool.currentAmount.toFixed(0)} / ${post.pool.targetAmount.toFixed(0)}
            </ThemedText>
          </View>
          <View style={styles.poolOdds}>
            <ThemedText style={[styles.poolOddsLabel, { color: theme.textSecondary }]}>Pool Odds</ThemedText>
            <ThemedText style={[styles.poolOddsValue, { color: BrandColors.primary }]}>
              {post.pool.totalOdds.toFixed(2)}x
            </ThemedText>
          </View>
        </View>
      ) : null}

      {post.type === "win_card" ? (
        <View style={[styles.winCard, { backgroundColor: BrandColors.primary + "20" }]}>
          <Feather name="award" size={32} color={BrandColors.primary} />
          <ThemedText style={[styles.winText, { color: BrandColors.primary }]}>Winner!</ThemedText>
        </View>
      ) : null}

      <View style={styles.postActions}>
        <Pressable style={styles.actionButton} onPress={() => handleLike(post.id)}>
          <Feather name="heart" size={20} color={theme.textSecondary} />
          <ThemedText style={[styles.actionCount, { color: theme.textSecondary }]}>
            {post.likes}
          </ThemedText>
        </Pressable>
        <Pressable style={styles.actionButton}>
          <Feather name="message-circle" size={20} color={theme.textSecondary} />
          <ThemedText style={[styles.actionCount, { color: theme.textSecondary }]}>
            {post.comments}
          </ThemedText>
        </Pressable>
        <Pressable style={styles.actionButton}>
          <Feather name="copy" size={20} color={theme.textSecondary} />
          <ThemedText style={[styles.actionCount, { color: theme.textSecondary }]}>Copy</ThemedText>
        </Pressable>
      </View>
    </Card>
  );

  return (
    <ThemedView style={styles.container}>
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={posts}
          renderItem={renderPost}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingTop: headerHeight + Spacing.lg, paddingBottom: tabBarHeight + Spacing.xl },
          ]}
          scrollIndicatorInsets={{ bottom: insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={BrandColors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name="rss" size={48} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No posts yet
              </ThemedText>
              <ThemedText style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                Follow bettors or place your first bet to see activity here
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
  listContent: {
    paddingHorizontal: Spacing.lg,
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
    textAlign: "center",
    paddingHorizontal: Spacing.xl,
  },
  postCard: {
    padding: Spacing.lg,
  },
  postHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  userDetails: {
    gap: 2,
  },
  userName: {
    fontSize: 15,
    fontWeight: "600",
  },
  postMeta: {
    fontSize: 12,
  },
  followButton: {
    padding: Spacing.sm,
  },
  betSlipPreview: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
  },
  betSlipHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  betSlipTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  betSlipDetails: {
    gap: Spacing.sm,
  },
  betSlipRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  betSlipLabel: {
    fontSize: 13,
  },
  betSlipValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  aiIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  aiText: {
    fontSize: 12,
    fontWeight: "500",
  },
  poolPreview: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
  },
  poolHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  poolTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  poolBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    gap: 4,
  },
  poolBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  poolProgress: {
    marginBottom: Spacing.sm,
  },
  progressBar: {
    height: 6,
    backgroundColor: "rgba(0,0,0,0.1)",
    borderRadius: 3,
    marginBottom: Spacing.xs,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  poolAmount: {
    fontSize: 12,
  },
  poolOdds: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  poolOddsLabel: {
    fontSize: 13,
  },
  poolOddsValue: {
    fontSize: 15,
    fontWeight: "700",
  },
  winCard: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  winText: {
    fontSize: 20,
    fontWeight: "700",
  },
  postActions: {
    flexDirection: "row",
    gap: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  actionCount: {
    fontSize: 13,
  },
});
