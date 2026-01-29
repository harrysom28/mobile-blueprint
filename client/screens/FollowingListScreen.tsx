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

type FollowingListRouteProp = RouteProp<ProfileStackParamList, "FollowingList">;

export default function FollowingListScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const route = useRoute<FollowingListRouteProp>();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { user: currentUser } = useAuthContext();
  const queryClient = useQueryClient();

  const { userId } = route.params;
  const isOwnProfile = userId === currentUser?.id;

  // Fetch following list
  const { data: following = [], isLoading } = useQuery<User[]>({
    queryKey: ["/api/following", userId],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/following/${userId}`);
      if (!response.ok) throw new Error("Failed to fetch following");
      return await response.json();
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
      queryClient.invalidateQueries({ queryKey: ["/api/following", userId] });
    },
  });

  const handleUnfollow = (followingId: string) => {
    if (!currentUser?.id) return;
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    unfollowMutation.mutate(followingId);
  };

  const renderFollowing = ({ item: followingUser }: { item: User }) => {
    const showUnfollowButton = isOwnProfile;

    return (
      <View style={[styles.followingItem, { backgroundColor: theme.backgroundSecondary }]}>
        <Avatar index={followingUser.avatarIndex || 0} size={50} />
        <View style={styles.followingInfo}>
          <ThemedText style={styles.followingName}>{followingUser.displayName}</ThemedText>
          <ThemedText style={[styles.followingUsername, { color: theme.textSecondary }]}>
            @{followingUser.username}
          </ThemedText>
        </View>
        {showUnfollowButton && (
          <Pressable
            style={[styles.unfollowButton, { backgroundColor: theme.backgroundTertiary }]}
            onPress={() => handleUnfollow(followingUser.id)}
          >
            <ThemedText style={[styles.unfollowButtonText, { color: theme.textSecondary }]}>
              Following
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
        data={following}
        renderItem={renderFollowing}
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
            <Feather name="user-plus" size={48} color={theme.textSecondary} />
            <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
              Not following anyone yet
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
  followingItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  followingInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  followingName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs / 2,
  },
  followingUsername: {
    fontSize: 14,
  },
  unfollowButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  unfollowButtonText: {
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

