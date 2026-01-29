import React from "react";
import { View, StyleSheet, ScrollView, Pressable, Alert, ActivityIndicator } from "react-native";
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
import { Button } from "@/components/Button";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";
import { formatCurrency } from "@/utils/currency";
import type { ProfileStackParamList } from "@/navigation/ProfileStackNavigator";
import type { Bet, User } from "@shared/schema";

export default function ProfileScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuthContext();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();

  // Fetch followers and following counts
  const { data: followers = [] } = useQuery<User[]>({
    queryKey: ["/api/followers", user?.id],
    enabled: !!user?.id,
  });

  const { data: following = [] } = useQuery<User[]>({
    queryKey: ["/api/following", user?.id],
    enabled: !!user?.id,
  });

  // Fetch recent bets
  const { data: recentBets = [], isLoading: betsLoading } = useQuery<Bet[]>({
    queryKey: ["/api/bets", user?.id],
    enabled: !!user?.id,
  });

  const recentBetsList = recentBets.slice(0, 5); // Show last 5 bets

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

          {/* Followers/Following Counts */}
          <View style={styles.socialStats}>
            <Pressable
              style={styles.socialStat}
              onPress={() => {
                if (!user?.id) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate("FollowersList", { userId: user.id });
              }}
            >
              <ThemedText style={styles.socialStatValue}>{followers.length}</ThemedText>
              <ThemedText style={[styles.socialStatLabel, { color: theme.textSecondary }]}>
                Followers
              </ThemedText>
            </Pressable>
            <View style={[styles.socialDivider, { backgroundColor: theme.border }]} />
            <Pressable
              style={styles.socialStat}
              onPress={() => {
                if (!user?.id) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate("FollowingList", { userId: user.id });
              }}
            >
              <ThemedText style={styles.socialStatValue}>{following.length}</ThemedText>
              <ThemedText style={[styles.socialStatLabel, { color: theme.textSecondary }]}>
                Following
              </ThemedText>
            </Pressable>
          </View>
        </View>

        <View style={styles.balanceCard}>
          <Card elevation={2} style={styles.balanceInner}>
            <ThemedText style={[styles.balanceLabel, { color: theme.textSecondary }]}>
              Wallet Balance
            </ThemedText>
            <ThemedText style={[styles.balanceAmount, { color: BrandColors.primary }]}>
              {formatCurrency(user?.walletBalance || 0)}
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

        {/* Recent Bets Section */}
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Recent Bets</ThemedText>
          {betsLoading ? (
            <Card elevation={1} style={styles.loadingCard}>
              <ActivityIndicator size="small" color={BrandColors.primary} />
            </Card>
          ) : recentBetsList.length > 0 ? (
            <Card elevation={1} style={styles.betsCard}>
              {recentBetsList.map((bet) => {
                const isWon = bet.status === "won" || bet.result === "won";
                const isLost = bet.status === "lost" || bet.result === "lost";
                const isPending = bet.status === "pending";

                return (
                  <Pressable
                    key={bet.id}
                    style={styles.recentBetItem}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      navigation.navigate("BetDetail", { betId: bet.id });
                    }}
                  >
                    <View style={styles.recentBetLeft}>
                      <View style={[
                        styles.recentBetStatusDot,
                        { backgroundColor: isPending ? BrandColors.accent : isWon ? BrandColors.primary : BrandColors.error }
                      ]} />
                      <View style={styles.recentBetInfo}>
                        <ThemedText style={styles.recentBetOdds}>
                          {bet.totalOdds.toFixed(2)}x
                        </ThemedText>
                        <ThemedText style={[styles.recentBetDate, { color: theme.textSecondary }]}>
                          {new Date(bet.createdAt).toLocaleDateString()}
                        </ThemedText>
                      </View>
                    </View>
                    <View style={styles.recentBetRight}>
                      <ThemedText style={[styles.recentBetStake, { color: theme.textSecondary }]}>
                        {formatCurrency(bet.stake)}
                      </ThemedText>
                      <ThemedText style={[
                        styles.recentBetStatus,
                        { color: isPending ? BrandColors.accent : isWon ? BrandColors.primary : BrandColors.error }
                      ]}>
                        {isPending ? "Pending" : isWon ? "Won" : "Lost"}
                      </ThemedText>
                    </View>
                  </Pressable>
                );
              })}
              {recentBets.length > 5 && (
                <Pressable
                  style={styles.viewAllBets}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    // Navigate to Bets tab via MainTabNavigator
                    const mainTabNavigator = (navigation as any).getParent()?.getParent();
                    if (mainTabNavigator) {
                      mainTabNavigator.navigate("BetSlipTab");
                    }
                  }}
                >
                  <ThemedText style={[styles.viewAllBetsText, { color: BrandColors.secondary }]}>
                    View All Bets
                  </ThemedText>
                  <Feather name="arrow-right" size={16} color={BrandColors.secondary} />
                </Pressable>
              )}
            </Card>
          ) : (
            <Card elevation={1} style={styles.emptyBetsCard}>
              <Feather name="file-text" size={32} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyBetsText, { color: theme.textSecondary }]}>
                No bets yet
              </ThemedText>
            </Card>
          )}
        </View>

        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Account</ThemedText>
          
          <Card elevation={1} style={styles.menuCard}>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate("EditProfile");
              }}
            >
              <View style={styles.menuItemLeft}>
                <Feather name="edit-3" size={20} color={theme.text} />
                <ThemedText style={styles.menuItemText}>Edit Profile</ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>

            <View style={[styles.menuDivider, { backgroundColor: theme.border }]} />

            <Pressable
              style={styles.menuItem}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate("Notifications");
              }}
            >
              <View style={styles.menuItemLeft}>
                <Feather name="bell" size={20} color={theme.text} />
                <ThemedText style={styles.menuItemText}>Notifications</ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>

            <View style={[styles.menuDivider, { backgroundColor: theme.border }]} />

            <Pressable
              style={styles.menuItem}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate("Leaderboard");
              }}
            >
              <View style={styles.menuItemLeft}>
                <Feather name="award" size={20} color={theme.text} />
                <ThemedText style={styles.menuItemText}>Ranks</ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>

            <View style={[styles.menuDivider, { backgroundColor: theme.border }]} />

            <Pressable
              style={styles.menuItem}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate("PrivacySecurity");
              }}
            >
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
    marginTop: 2,
    marginBottom: 0,
  },
  streakContainer: {
    marginTop: Spacing.xs / 2,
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
    marginBottom: Spacing.lg,
  },
  balanceInner: {
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  balanceLabel: {
    fontSize: 13,
    marginBottom: Spacing.xs / 2,
  },
  balanceAmount: {
    fontSize: 26,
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
  socialStats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xs,
    gap: Spacing.lg,
  },
  socialStat: {
    flex: 1,
    alignItems: "center",
  },
  socialStatValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  socialStatLabel: {
    fontSize: 13,
    marginTop: Spacing.xs,
  },
  socialDivider: {
    width: 1,
    height: 40,
  },
  loadingCard: {
    padding: Spacing.xl,
    alignItems: "center",
  },
  betsCard: {
    padding: 0,
    overflow: "hidden",
  },
  recentBetItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.05)",
  },
  recentBetLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  recentBetStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  recentBetInfo: {
    gap: 2,
  },
  recentBetOdds: {
    fontSize: 16,
    fontWeight: "600",
  },
  recentBetDate: {
    fontSize: 12,
  },
  recentBetRight: {
    alignItems: "flex-end",
    gap: 2,
  },
  recentBetStake: {
    fontSize: 14,
    fontWeight: "500",
  },
  recentBetStatus: {
    fontSize: 12,
    fontWeight: "600",
  },
  viewAllBets: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.md,
    gap: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  viewAllBetsText: {
    fontSize: 14,
    fontWeight: "600",
  },
  emptyBetsCard: {
    padding: Spacing.xl,
    alignItems: "center",
    gap: Spacing.sm,
  },
  emptyBetsText: {
    fontSize: 14,
  },
});
