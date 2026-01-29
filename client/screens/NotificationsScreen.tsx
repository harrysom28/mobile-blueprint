import React, { useState } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, getApiUrl } from "@/lib/query-client";

interface Notification {
  id: string;
  type: "bet_won" | "bet_lost" | "pool_won" | "pool_closed" | "new_follower" | "comment" | "like";
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  relatedId?: string; // betId, poolId, userId, etc.
}

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();

  const { user } = useAuthContext();
  
  const { data: notifications = [], isLoading, refetch, isRefetching } = useQuery<Notification[]>({
    queryKey: ["/api/notifications", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const baseUrl = getApiUrl();
      const url = new URL("/api/notifications", baseUrl);
      url.searchParams.set("userId", user.id);
      const response = await fetch(url.toString(), { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch notifications");
      return await response.json();
    },
    enabled: !!user?.id,
  });

  const getNotificationIcon = (type: Notification["type"]) => {
    switch (type) {
      case "bet_won":
      case "pool_won":
        return { name: "check-circle", color: BrandColors.success };
      case "bet_lost":
        return { name: "x-circle", color: BrandColors.error };
      case "pool_closed":
        return { name: "lock", color: theme.textSecondary };
      case "new_follower":
        return { name: "user-plus", color: BrandColors.primary };
      case "comment":
        return { name: "message-circle", color: BrandColors.info };
      case "like":
        return { name: "heart", color: BrandColors.error };
      default:
        return { name: "bell", color: theme.textSecondary };
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  };

  const renderNotification = ({ item }: { item: Notification }) => {
    const icon = getNotificationIcon(item.type);
    
    return (
      <Card
        style={[
          styles.notificationCard,
          !item.read && { backgroundColor: theme.backgroundSecondary + "80" },
        ]}
        elevation={item.read ? 0 : 1}
      >
        <View style={styles.notificationContent}>
          <View style={[styles.iconContainer, { backgroundColor: icon.color + "20" }]}>
            <Feather name={icon.name as any} size={20} color={icon.color} />
          </View>
          <View style={styles.notificationText}>
            <ThemedText style={styles.notificationTitle}>{item.title}</ThemedText>
            <ThemedText style={[styles.notificationMessage, { color: theme.textSecondary }]}>
              {item.message}
            </ThemedText>
            <ThemedText style={[styles.notificationTime, { color: theme.textDisabled }]}>
              {formatTime(item.createdAt)}
            </ThemedText>
          </View>
        </View>
        {!item.read && <View style={[styles.unreadDot, { backgroundColor: BrandColors.primary }]} />}
      </Card>
    );
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
    },
    listContent: {
      padding: Spacing.md,
      paddingBottom: Spacing.xl,
    },
    notificationCard: {
      marginBottom: Spacing.md,
      padding: Spacing.md,
      position: "relative",
    },
    notificationContent: {
      flexDirection: "row",
      alignItems: "flex-start",
    },
    iconContainer: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: "center",
      alignItems: "center",
      marginRight: Spacing.md,
    },
    notificationText: {
      flex: 1,
    },
    notificationTitle: {
      fontSize: 16,
      fontWeight: "600",
      marginBottom: 4,
    },
    notificationMessage: {
      fontSize: 14,
      lineHeight: 20,
      marginBottom: 4,
    },
    notificationTime: {
      fontSize: 12,
      marginTop: 2,
    },
    unreadDot: {
      position: "absolute",
      top: Spacing.md,
      right: Spacing.md,
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: Spacing.xl,
    },
    emptyText: {
      fontSize: 16,
      textAlign: "center",
      marginTop: Spacing.md,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
  });

  if (isLoading) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      </ThemedView>
    );
  }

  if (notifications.length === 0) {
    return (
      <ThemedView style={styles.container}>
        <View
          style={[
            styles.emptyContainer,
            {
              paddingTop: headerHeight + Spacing.xl,
              paddingBottom: tabBarHeight + Spacing.xl,
            },
          ]}
        >
          <Feather name="bell-off" size={48} color={theme.textSecondary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            No notifications yet
          </ThemedText>
          <ThemedText style={[styles.emptyText, { color: theme.textDisabled, fontSize: 14, marginTop: Spacing.sm }]}>
            You'll see updates about your bets, pools, and activity here
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <FlatList
        data={notifications}
        renderItem={renderNotification}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingTop: headerHeight + Spacing.lg,
            paddingBottom: tabBarHeight + Spacing.xl,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={BrandColors.primary}
          />
        }
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      />
    </ThemedView>
  );
}

