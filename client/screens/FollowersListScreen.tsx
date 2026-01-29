import React from "react";
import { View, StyleSheet, FlatList, Pressable, ActivityIndicator } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";
import type { ProfileStackParamList } from "@/navigation/ProfileStackNavigator";
import type { RouteProp } from "@react-navigation/native";
import type { User } from "@shared/schema";

type FollowersListRouteProp = RouteProp<ProfileStackParamList, "FollowersList">;

export default function FollowersListScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const route = useRoute<FollowersListRouteProp>();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { user: currentUser } = useAuthContext();
  const queryClient = useQueryClient();

  const { userId } = route.params;
  const isOwnProfile = userId === currentUser?.id;

  // Fetch followers list
  const { data: followers = [], isLoading } = useQuery<User[]>({
    queryKey: ["/api/followers", userId],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/followers/${userId}`);
      if (!response.ok) throw new Error("Failed to fetch followers");
      return await response.json();
    },
  });

  // Fetch current user's following list to show follow/unfollow buttons
  const { data: following = [] } = useQuery<User[]>({
    queryKey: ["/api/following", currentUser?.id],
    queryFn: async () => {
      if (!currentUser?.id) return [];
      const response = await apiRequest("GET", `/api/following/${currentUser.id}`);
      if (!response.ok) return [];
      return await response.json();
    },
    enabled: !!currentUser?.id && isOwnProfile,
  });

  const followingSet = new Set(following.map(u => u.id));

  const followMutation = useMutation({
    mutationFn: async (followingId: string) => {
      if (!currentUser?.id) throw new Error("Not logged in");
      await apiRequest("POST", "/api/follow", {
        followerId: currentUser.id,
        followingId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/following", currentUser?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/followers", userId] });
    },
  });

  const unfollowMutation = useMutation({
    mutationFn: async (followingId: string) => {
      if (!currentUser?.id) throw new Error("Not logged in");
      await apiRequest("POST", "/api/unfollow", {
        followerId: currentUser.id,
        followingId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/following", currentUser?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/followers", userId] });
    },
  });

  const handleFollowToggle = (followerId: string) => {
    if (!currentUser?.id) return;
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const isFollowing = followingSet.has(followerId);
    
    if (isFollowing) {
      unfollowMutation.mutate(followerId);
    } else {
      followMutation.mutate(followerId);
    }
  };

  const renderFollower = ({ item: follower }: { item: User }) => {
    const isFollowing = followingSet.has(follower.id);
    const showFollowButton = isOwnProfile && follower.id !== currentUser?.id;

    return (
      <View style={[styles.followerItem, { backgroundColor: theme.backgroundSecondary }]}>
        <Avatar index={follower.avatarIndex || 0} size={50} />
        <View style={styles.followerInfo}>
          <ThemedText style={styles.followerName}>{follower.displayName}</ThemedText>
          <ThemedText style={[styles.followerUsername, { color: theme.textSecondary }]}>
            @{follower.username}
          </ThemedText>
        </View>
        {showFollowButton && (
          <Pressable
            style={[
              styles.followButton,
              isFollowing
                ? { backgroundColor: theme.backgroundTertiary }
                : { backgroundColor: BrandColors.primary },
            ]}
            onPress={() => handleFollowToggle(follower.id)}
          >
            <ThemedText
              style={[
                styles.followButtonText,
                { color: isFollowing ? theme.textSecondary : "#FFFFFF" },
              ]}
            >
              {isFollowing ? "Following" : "Follow"}
            </ThemedText>
          </Pressable>
        )}
      </View>
    );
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

  return (
    <ThemedView style={styles.container}>
      <FlatList
        data={followers}
        renderItem={renderFollower}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingTop: headerHeight + Spacing.md,
            paddingBottom: tabBarHeight + Spacing.xl,
          },
        ]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Feather name="users" size={48} color={theme.textSecondary} />
            <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
              No followers yet
            </ThemedText>
          </View>
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  followerItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  followerInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  followerName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs / 2,
  },
  followerUsername: {
    fontSize: 14,
  },
  followButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  followButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing.xxl * 2,
  },
  emptyText: {
    fontSize: 16,
    marginTop: Spacing.md,
  },
});

