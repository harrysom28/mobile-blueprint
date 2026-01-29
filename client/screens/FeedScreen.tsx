import React, { useState, useEffect, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, queryClient, getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/utils/currency";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { FeedStackParamList } from "@/navigation/FeedStackNavigator";
import type { Post, User, Bet, Pool } from "@shared/schema";
import { useAuthContext } from "@/contexts/AuthContext";

type FeedPost = Post & { user: User; bet?: Bet | null; pool?: Pool | null; isLiked?: boolean };

export default function FeedScreen() {
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<FeedStackParamList>>();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuthContext();

  const { data: posts = [], isLoading, refetch, isRefetching } = useQuery<FeedPost[]>({
    queryKey: ["/api/feed", user?.id],
    queryFn: async () => {
      const baseUrl = getApiUrl();
      const url = new URL("/api/feed", baseUrl);
      if (user?.id) {
        url.searchParams.set("userId", user.id);
      }
      const response = await fetch(url.toString(), { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch feed");
      return await response.json();
    },
  });

  // Track liked posts locally for optimistic updates
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [likeCounts, setLikeCounts] = useState<Map<string, number>>(new Map());
  
  // Initialize liked posts and counts from fetched data
  useEffect(() => {
    if (posts && posts.length > 0) {
      const liked = new Set<string>();
      const counts = new Map<string, number>();
      
      posts.forEach(post => {
        if (post && post.id) {
          if (post.isLiked === true) {
            liked.add(post.id);
          }
          counts.set(post.id, typeof post.likes === 'number' ? post.likes : 0);
        }
      });
      
      setLikedPosts(liked);
      setLikeCounts(counts);
    } else if (posts && posts.length === 0) {
      // Reset when posts are empty
      setLikedPosts(new Set());
      setLikeCounts(new Map());
    }
  }, [posts]);

  // Track which users are being followed
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());

  // Fetch following list once when user is available
  const { data: following = [] } = useQuery<User[]>({
    queryKey: ["/api/following", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const response = await apiRequest("GET", `/api/following/${user.id}`);
      if (!response.ok) return [];
      return await response.json();
    },
    enabled: !!user,
  });

  // Update following set when following list changes
  useEffect(() => {
    if (following.length > 0) {
      const newFollowingSet = new Set(following.map(u => u.id));
      setFollowingSet(newFollowingSet);
    } else {
      setFollowingSet(new Set());
    }
  }, [following]);

  const likeMutation = useMutation({
    mutationFn: async (postId: string) => {
      if (!user?.id) throw new Error("Not logged in");
      
      // Optimistically determine the new state
      const wasLiked = likedPosts.has(postId);
      const currentCount = likeCounts.get(postId) ?? (posts.find(p => p.id === postId)?.likes ?? 0);
      
      const response = await apiRequest("POST", `/api/posts/${postId}/like`, { userId: user.id });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to like post");
      }
      
      const result = await response.json();
      console.log("Like API response:", result); // Debug log
      
      // Ensure we have the correct format
      if (result.liked !== undefined && typeof result.likes === 'number') {
        return { ...result, postId };
      } else {
        // Fallback: use optimistic update
        return { 
          postId, 
          liked: !wasLiked, 
          likes: wasLiked ? Math.max(0, currentCount - 1) : currentCount + 1 
        };
      }
    },
    onSuccess: (result) => {
      const { postId, liked, likes } = result;
      
      // Update liked state immediately
      setLikedPosts(prev => {
        const next = new Set(prev);
        if (liked) {
          next.add(postId);
        } else {
          next.delete(postId);
        }
        return next;
      });
      
      // Update like count immediately
      setLikeCounts(prev => {
        const next = new Map(prev);
        next.set(postId, likes);
        return next;
      });
      
      // Update the post's like count in cache
      queryClient.setQueryData<FeedPost[]>(["/api/feed", user?.id], (old) => {
        if (!old) return old;
        return old.map(post => 
          post.id === postId 
            ? { ...post, likes, isLiked: liked }
            : post
        );
      });
    },
    onError: (error) => {
      console.error("Like error:", error);
      // Revert by refetching
      queryClient.invalidateQueries({ queryKey: ["/api/feed", user?.id] });
    },
  });

  const handleLike = (postId: string) => {
    if (!user?.id) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    likeMutation.mutate(postId);
  };

  const followMutation = useMutation({
    mutationFn: async ({ followerId, followingId }: { followerId: string; followingId: string }) => {
      await apiRequest("POST", "/api/follow", { followerId, followingId });
    },
    onSuccess: (_, variables) => {
      setFollowingSet(prev => new Set(prev).add(variables.followingId));
      // Invalidate following query to refresh the list
      queryClient.invalidateQueries({ queryKey: ["/api/following", user?.id] });
    },
  });

  const unfollowMutation = useMutation({
    mutationFn: async ({ followerId, followingId }: { followerId: string; followingId: string }) => {
      await apiRequest("POST", "/api/unfollow", { followerId, followingId });
    },
    onSuccess: (_, variables) => {
      setFollowingSet(prev => {
        const next = new Set(prev);
        next.delete(variables.followingId);
        return next;
      });
      // Invalidate following query to refresh the list
      queryClient.invalidateQueries({ queryKey: ["/api/following", user?.id] });
    },
  });

  const handleFollow = (postUserId: string) => {
    if (!user) return;
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const isFollowing = followingSet.has(postUserId);
    
    if (isFollowing) {
      unfollowMutation.mutate({ followerId: user.id, followingId: postUserId });
    } else {
      followMutation.mutate({ followerId: user.id, followingId: postUserId });
    }
  };

  const copyMutation = useMutation({
    mutationFn: async (post: FeedPost) => {
      if ((post.type === "bet_slip" || post.type === "win_card") && post.bet) {
        // Check if bet is lost - don't allow copying lost bets
        if (post.bet.status === "lost" || post.bet.result === "lost") {
          throw new Error("Cannot copy a lost bet");
        }
        
        // Fetch bet details with legs
        const response = await apiRequest("GET", `/api/bets/detail/${post.bet.id}`);
        if (!response.ok) {
          throw new Error("Failed to fetch bet details");
        }
        
        const betDetail = await response.json();
        
        if (!betDetail.legs || betDetail.legs.length === 0) {
          throw new Error("No bet legs found");
        }
        
        const now = new Date();
        const validSelections: Array<{ match: any; selection: string; odds: number }> = [];
        
        // Fetch fresh match data for accurate current odds
        const matchIds = betDetail.legs
          .filter((leg: any) => leg.match)
          .map((leg: any) => leg.match.id || leg.match._id);
        
        // Fetch all matches in parallel to get current odds
        const matchPromises = matchIds.map(async (matchId: string) => {
          try {
            const matchResponse = await apiRequest("GET", `/api/matches/${matchId}`);
            if (matchResponse.ok) {
              return await matchResponse.json();
            }
          } catch (error) {
            console.error(`Failed to fetch match ${matchId}:`, error);
          }
          return null;
        });
        
        const freshMatches = await Promise.all(matchPromises);
        const matchMap = new Map(freshMatches.filter(m => m).map(m => [m.id || m._id, m]));
        
        // Process each leg
        for (const leg of betDetail.legs) {
          if (!leg.match) continue; // Skip legs with missing matches
          
          const matchId = leg.match.id || leg.match._id;
          // Use fresh match data if available, otherwise fall back to bet detail match data
          const match = matchMap.get(matchId) || leg.match;
          const matchStartTime = new Date(match.startTime);
          
          // Check if match has ended - remove from bet slip
          const matchEnded = match.result !== null || 
                           match.status === "finished" || 
                           match.status === "FT";
          
          if (matchEnded) {
            continue; // Skip ended matches
          }
          
          // Determine current odds based on match status
          let currentOdds = leg.odds; // Default to original odds
          
          // If match has started (live or past start time), use current match odds
          if (match.isLive || matchStartTime < now) {
            // Get current odds based on selection type
            if (leg.selection === "home") {
              currentOdds = match.homeOdds;
            } else if (leg.selection === "away") {
              currentOdds = match.awayOdds;
            } else if (leg.selection === "draw") {
              currentOdds = match.drawOdds || leg.odds; // Fallback to original if no draw odds
            } else {
              // For other market types (over/under, etc.), we'd need market-specific odds
              // For now, keep original odds but could be enhanced with market data
              currentOdds = leg.odds;
            }
          }
          
          validSelections.push({
            match,
            selection: leg.selection,
            odds: currentOdds,
          });
        }
        
        if (validSelections.length === 0) {
          throw new Error("No valid matches available (all matches have ended)");
        }
        
        return validSelections;
      }
      return null;
    },
    onSuccess: (selections, post) => {
      if (selections) {
        // Navigate to bet slip with copied selections
        navigation.navigate("BetSlip", { selections });
      } else if (post.type === "pool_invite" && post.pool) {
        // Navigate to pool detail page
        navigation.navigate("PoolDetail", { pool: post.pool });
      }
    },
    onError: (error: Error) => {
      console.error("Error copying post:", error);
      Alert.alert("Cannot Copy Bet", error.message || "Failed to copy bet");
    },
  });

  const handleCopy = (post: FeedPost) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    if (post.type === "pool_invite" && post.pool) {
      // Direct navigation for pools (no API call needed)
      navigation.navigate("PoolDetail", { pool: post.pool });
    } else {
      // For bet slips and win cards, fetch details first
      copyMutation.mutate(post);
    }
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
        {user && user.id !== post.user.id && (
          <Pressable 
            style={styles.followButton}
            onPress={() => handleFollow(post.user.id)}
          >
            <Feather 
              name={followingSet.has(post.user.id) ? "user-check" : "user-plus"} 
              size={18} 
              color={followingSet.has(post.user.id) ? BrandColors.primary : BrandColors.secondary} 
            />
        </Pressable>
        )}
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
              <ThemedText style={styles.betSlipValue}>{formatCurrency(post.bet.stake)}</ThemedText>
            </View>
            <View style={styles.betSlipRow}>
              <ThemedText style={[styles.betSlipLabel, { color: theme.textSecondary }]}>Potential Win</ThemedText>
              <ThemedText style={[styles.betSlipValue, { color: BrandColors.primary }]}>
                {formatCurrency(post.bet.potentialWin)}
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
              {formatCurrency(post.pool.currentAmount, 0)} / {formatCurrency(post.pool.targetAmount, 0)}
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
        <Pressable 
          style={styles.actionButton}
          onPress={() => handleLike(post.id)}
          disabled={likeMutation.isPending}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          {(() => {
            const isLiked = likedPosts.has(post.id) || post.isLiked === true;
            const count = likeCounts.has(post.id) ? likeCounts.get(post.id)! : (typeof post.likes === 'number' ? post.likes : 0);
            
            return (
              <View style={styles.likeButtonContent}>
                {isLiked ? (
                  <MaterialCommunityIcons name="heart" size={20} color={BrandColors.error} />
                ) : (
                  <MaterialCommunityIcons name="heart-outline" size={20} color={theme.textSecondary} />
                )}
                <ThemedText style={[
                  styles.actionCount, 
                  { color: isLiked ? BrandColors.error : theme.textSecondary }
                ]}>
                  {count}
          </ThemedText>
              </View>
            );
          })()}
        </Pressable>
        <Pressable
          style={styles.actionButton}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("Comments", { postId: post.id });
          }}
        >
          <Feather name="message-circle" size={20} color={theme.textSecondary} />
          <ThemedText style={[styles.actionCount, { color: theme.textSecondary }]}>
            {post.comments}
          </ThemedText>
        </Pressable>
        {(post.type === "bet_slip" || post.type === "win_card") && post.bet && post.bet.status === "lost" ? null : (
          <Pressable style={styles.actionButton} onPress={() => handleCopy(post)}>
          <Feather name="copy" size={20} color={theme.textSecondary} />
          <ThemedText style={[styles.actionCount, { color: theme.textSecondary }]}>Copy</ThemedText>
        </Pressable>
        )}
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
    justifyContent: "center",
    height: 32,
    minWidth: 50,
  },
  likeButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  actionCount: {
    fontSize: 13,
    minWidth: 20,
    textAlign: "left",
  },
});
