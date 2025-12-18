import React from "react";
import { View, StyleSheet, ScrollView, Pressable, Alert } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";

export default function ProfileScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuthContext();

  const handleLogout = () => {
    Alert.alert(
      "Log Out",
      "Are you sure you want to log out?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
          style: "destructive",
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            logout();
          },
        },
      ]
    );
  };

  const stats = [
    { label: "Total Bets", value: user?.totalBets || 0, icon: "trending-up" as const },
    { label: "Won", value: user?.wonBets || 0, icon: "check-circle" as const },
    { label: "Win Rate", value: user?.totalBets ? `${Math.round((user.wonBets / user.totalBets) * 100)}%` : "0%", icon: "percent" as const },
    { label: "ROI", value: `${(user?.roi || 0).toFixed(1)}%`, icon: "bar-chart-2" as const },
  ];

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.xl, paddingBottom: tabBarHeight + Spacing.xl },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      >
        <View style={styles.profileHeader}>
          <Avatar index={user?.avatarIndex || 0} size={80} />
          <ThemedText style={styles.displayName}>{user?.displayName}</ThemedText>
          <ThemedText style={[styles.username, { color: theme.textSecondary }]}>
            @{user?.username}
          </ThemedText>
          
          <View style={styles.streakContainer}>
            {(user?.currentStreak || 0) > 0 ? (
              <View style={[styles.streakBadge, { backgroundColor: BrandColors.accent }]}>
                <Feather name="zap" size={14} color="#FFFFFF" />
                <ThemedText style={styles.streakText}>
                  {user?.currentStreak} Win Streak
                </ThemedText>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.balanceCard}>
          <Card elevation={2} style={styles.balanceInner}>
            <ThemedText style={[styles.balanceLabel, { color: theme.textSecondary }]}>
              Wallet Balance
            </ThemedText>
            <ThemedText style={[styles.balanceAmount, { color: BrandColors.primary }]}>
              ${(user?.walletBalance || 0).toFixed(2)}
            </ThemedText>
          </Card>
        </View>

        <View style={styles.statsGrid}>
          {stats.map((stat, index) => (
            <Card key={index} elevation={1} style={styles.statCard}>
              <Feather name={stat.icon} size={20} color={BrandColors.secondary} />
              <ThemedText style={styles.statValue}>{stat.value}</ThemedText>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                {stat.label}
              </ThemedText>
            </Card>
          ))}
        </View>

        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Account</ThemedText>
          
          <Card elevation={1} style={styles.menuCard}>
            <Pressable style={styles.menuItem}>
              <View style={styles.menuItemLeft}>
                <Feather name="edit-3" size={20} color={theme.text} />
                <ThemedText style={styles.menuItemText}>Edit Profile</ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>

            <View style={[styles.menuDivider, { backgroundColor: theme.border }]} />

            <Pressable style={styles.menuItem}>
              <View style={styles.menuItemLeft}>
                <Feather name="bell" size={20} color={theme.text} />
                <ThemedText style={styles.menuItemText}>Notifications</ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>

            <View style={[styles.menuDivider, { backgroundColor: theme.border }]} />

            <Pressable style={styles.menuItem}>
              <View style={styles.menuItemLeft}>
                <Feather name="shield" size={20} color={theme.text} />
                <ThemedText style={styles.menuItemText}>Privacy & Security</ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>
          </Card>
        </View>

        <View style={styles.section}>
          <Button
            onPress={handleLogout}
            style={[styles.logoutButton, { backgroundColor: BrandColors.error }]}
          >
            Log Out
          </Button>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  profileHeader: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  displayName: {
    fontSize: 24,
    fontWeight: "700",
    marginTop: Spacing.md,
  },
  username: {
    fontSize: 14,
    marginTop: Spacing.xs,
  },
  streakContainer: {
    marginTop: Spacing.md,
    minHeight: 28,
  },
  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    gap: Spacing.xs,
  },
  streakText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  balanceCard: {
    marginBottom: Spacing.xl,
  },
  balanceInner: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
  },
  balanceLabel: {
    fontSize: 14,
    marginBottom: Spacing.xs,
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: "700",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  statCard: {
    width: "47%",
    alignItems: "center",
    paddingVertical: Spacing.lg,
  },
  statValue: {
    fontSize: 22,
    fontWeight: "700",
    marginTop: Spacing.sm,
  },
  statLabel: {
    fontSize: 12,
    marginTop: Spacing.xs,
  },
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  menuCard: {
    padding: 0,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
  },
  menuItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  menuItemText: {
    fontSize: 16,
  },
  menuDivider: {
    height: 1,
    marginLeft: Spacing.lg + 20 + Spacing.md,
  },
  logoutButton: {
    marginTop: Spacing.md,
  },
});
