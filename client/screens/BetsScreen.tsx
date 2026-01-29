import React, { useState } from "react";
import { View, StyleSheet, FlatList, Pressable, ActivityIndicator, TextInput, Alert, RefreshControl, Platform } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { CompositeNavigationProp } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, queryClient, getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/utils/currency";
import type { BetSlipStackParamList } from "@/navigation/BetSlipStackNavigator";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Bet, Pool } from "@shared/schema";

type BetsScreenNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<BetSlipStackParamList>,
  NativeStackNavigationProp<RootStackParamList>
>;

type TabType = "open" | "closed" | "pools" | "load";

export default function BetsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BetsScreenNavigationProp>();
  const { user } = useAuthContext();
  const [activeTab, setActiveTab] = useState<TabType>("open");
  const [betCode, setBetCode] = useState("");

  const { data: bets = [], isLoading: betsLoading, refetch: refetchBets, isRefetching: betsRefetching } = useQuery<Bet[]>({
    queryKey: ["/api/bets", user?.id],
    enabled: !!user?.id && (activeTab === "open" || activeTab === "closed"),
  });

  const { data: pools = [], isLoading: poolsLoading, refetch: refetchPools, isRefetching: poolsRefetching } = useQuery<Pool[]>({
    queryKey: ["/api/pools", user?.id],
    queryFn: async () => {
      const baseUrl = getApiUrl();
      const url = new URL("/api/pools", baseUrl);
      if (user?.id) {
        url.searchParams.set("userId", user.id);
      }
      const response = await fetch(url.toString(), {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch pools");
      return await response.json();
    },
    enabled: activeTab === "pools" && !!user?.id,
  });

  const loadBetMutation = useMutation({
    mutationFn: async (code: string) => {
      const baseUrl = getApiUrl();
      const url = new URL(`/api/bets/by-id/${code}`, baseUrl);
      const response = await fetch(url.toString(), {
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Bet not found" }));
        throw new Error(error.error || "Bet not found");
      }
      return await response.json();
    },
    onSuccess: (bet) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/bets", user?.id] });
      // Navigate to bet detail
      navigation.navigate("BetDetail", { betId: bet.id });
    },
    onError: (error: Error) => {
      if (typeof window !== "undefined" && window.alert) {
        window.alert(`Error: ${error.message}`);
      } else {
        Alert.alert("Error", error.message);
      }
    },
  });

  const openBets = bets.filter(b => b.status === "pending");
  const closedBets = bets.filter(b => b.status !== "pending");
  
  // Pools are already filtered by the API if userId is provided
  const userPools = pools;

  const tabs = [
    { id: "open" as TabType, label: "Open", icon: "clock" as const },
    { id: "closed" as TabType, label: "Closed", icon: "check-circle" as const },
    { id: "pools" as TabType, label: "Pools", icon: "users" as const },
    { id: "load" as TabType, label: "Load Code", icon: "download" as const },
  ];

  const renderBet = ({ item: bet }: { item: Bet }) => {
    const isWon = bet.status === "won" || bet.result === "won";
    const isLost = bet.status === "lost" || bet.result === "lost";
    const isPending = bet.status === "pending";

    return (
      <Card
        elevation={1}
        style={styles.betCard}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          navigation.navigate("BetDetail", { betId: bet.id });
        }}
      >
        <View style={styles.betHeader}>
          <View style={styles.betStatus}>
            <View style={[
              styles.statusDot,
              { backgroundColor: isPending ? BrandColors.accent : isWon ? BrandColors.primary : BrandColors.error }
            ]} />
            <ThemedText style={styles.betStatusText}>
              {isPending ? "Pending" : isWon ? "Won" : "Lost"}
            </ThemedText>
          </View>
          <ThemedText style={[styles.betDate, { color: theme.textSecondary }]}>
            {new Date(bet.createdAt).toLocaleDateString()}
          </ThemedText>
        </View>

        <View style={styles.betDetails}>
          <View style={styles.betRow}>
            <ThemedText style={[styles.betLabel, { color: theme.textSecondary }]}>Stake</ThemedText>
            <ThemedText style={styles.betValue}>{formatCurrency(bet.stake)}</ThemedText>
          </View>
          <View style={styles.betRow}>
            <ThemedText style={[styles.betLabel, { color: theme.textSecondary }]}>Odds</ThemedText>
            <ThemedText style={styles.betValue}>{bet.totalOdds.toFixed(2)}x</ThemedText>
          </View>
          <View style={styles.betRow}>
            <ThemedText style={[styles.betLabel, { color: theme.textSecondary }]}>Potential Win</ThemedText>
            <ThemedText style={[styles.betValue, { color: BrandColors.primary }]}>
              {formatCurrency(bet.potentialWin)}
            </ThemedText>
          </View>
        </View>

        {bet.aiRiskScore && (
          <View style={[styles.aiBadge, { backgroundColor: BrandColors.accent + "20" }]}>
            <Feather name="zap" size={12} color={BrandColors.accent} />
            <ThemedText style={[styles.aiText, { color: BrandColors.accent }]}>
              AI Risk: {bet.aiRiskScore}/100
            </ThemedText>
          </View>
        )}

        <View style={styles.betCodeRow}>
          <ThemedText style={[styles.betCodeLabel, { color: theme.textSecondary }]}>Bet Code:</ThemedText>
          <Pressable
            onPress={async () => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              try {
                if (Platform.OS === "web") {
                  // Web clipboard API
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(bet.id);
                  } else {
                    // Fallback for older browsers
                    const textArea = document.createElement("textarea");
                    textArea.value = bet.id;
                    textArea.style.position = "fixed";
                    textArea.style.opacity = "0";
                    document.body.appendChild(textArea);
                    textArea.select();
                    document.execCommand("copy");
                    document.body.removeChild(textArea);
                  }
                } else {
                  // Native clipboard - try expo-clipboard, fallback to showing code
                  try {
                    const Clipboard = await import("expo-clipboard");
                    await Clipboard.setStringAsync(bet.id);
                  } catch (e) {
                    // If native module not available, just show the full code
                    Alert.alert("Bet Code", bet.id, [
                      { text: "OK" }
                    ]);
                    return;
                  }
                }
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                if (Platform.OS === "web" && typeof window !== "undefined" && window.alert) {
                  window.alert("Bet code copied!");
                } else {
                  Alert.alert("Copied", "Bet code copied to clipboard");
                }
              } catch (error) {
                console.error("Failed to copy bet code:", error);
                // Fallback: show the full bet code in an alert
                Alert.alert("Bet Code", bet.id, [
                  { text: "OK" }
                ]);
              }
            }}
          >
            <ThemedText style={[styles.betCode, { color: BrandColors.primary }]}>{bet.id.slice(0, 8)}</ThemedText>
            <Feather name="copy" size={14} color={BrandColors.primary} style={{ marginLeft: Spacing.xs }} />
          </Pressable>
        </View>
      </Card>
    );
  };

  const renderPool = ({ item: pool }: { item: Pool }) => {
    const progress = (pool.currentAmount / pool.targetAmount) * 100;
    const deadline = new Date(pool.deadline);
    const isExpired = deadline < new Date();

    return (
      <Card
        elevation={1}
        style={styles.poolCard}
        onPress={() => {
          // Navigate to PoolDetail in RootStack
          (navigation as any).getParent()?.navigate("PoolDetail", { pool });
        }}
      >
        <View style={styles.poolHeader}>
          <ThemedText style={styles.poolTitle}>{pool.title}</ThemedText>
          <View style={[
            styles.poolStatusBadge,
            { backgroundColor: pool.status === "active" ? BrandColors.primary + "20" : theme.backgroundSecondary }
          ]}>
            <ThemedText style={[
              styles.poolStatusText,
              { color: pool.status === "active" ? BrandColors.primary : theme.textSecondary }
            ]}>
              {pool.status}
            </ThemedText>
          </View>
        </View>

        {pool.description && (
          <ThemedText style={[styles.poolDescription, { color: theme.textSecondary }]} numberOfLines={2}>
            {pool.description}
          </ThemedText>
        )}

        <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: BrandColors.primary, width: `${Math.min(progress, 100)}%` },
            ]}
          />
        </View>

        <View style={styles.poolStats}>
          <View style={styles.poolStat}>
            <ThemedText style={[styles.poolStatLabel, { color: theme.textSecondary }]}>Raised</ThemedText>
            <ThemedText style={styles.poolStatValue}>{formatCurrency(pool.currentAmount, 0)}</ThemedText>
          </View>
          <View style={styles.poolStat}>
            <ThemedText style={[styles.poolStatLabel, { color: theme.textSecondary }]}>Target</ThemedText>
            <ThemedText style={styles.poolStatValue}>{formatCurrency(pool.targetAmount, 0)}</ThemedText>
          </View>
          <View style={styles.poolStat}>
            <ThemedText style={[styles.poolStatLabel, { color: theme.textSecondary }]}>Participants</ThemedText>
            <ThemedText style={styles.poolStatValue}>{pool.participantCount}</ThemedText>
          </View>
        </View>

        <View style={styles.poolFooter}>
          <ThemedText style={[styles.poolOdds, { color: BrandColors.primary }]}>
            {pool.totalOdds.toFixed(2)}x
          </ThemedText>
          <ThemedText style={[styles.poolDeadline, { color: theme.textSecondary }]}>
            {isExpired ? "Expired" : `Closes ${deadline.toLocaleDateString()}`}
          </ThemedText>
        </View>
      </Card>
    );
  };

  const renderLoadCode = () => {
    return (
      <View style={styles.loadCodeContainer}>
        <Card elevation={2} style={styles.loadCodeCard}>
          <Feather name="download" size={32} color={BrandColors.primary} style={styles.loadIcon} />
          <ThemedText style={styles.loadTitle}>Load Bet by Code</ThemedText>
          <ThemedText style={[styles.loadDescription, { color: theme.textSecondary }]}>
            Enter a bet code to view and track a bet
          </ThemedText>

          <TextInput
            style={[styles.codeInput, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
            value={betCode}
            onChangeText={setBetCode}
            placeholder="Enter bet code"
            placeholderTextColor={theme.textDisabled}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Button
            onPress={() => {
              if (!betCode.trim()) {
                if (typeof window !== "undefined" && window.alert) {
                  window.alert("Please enter a bet code");
                } else {
                  Alert.alert("Error", "Please enter a bet code");
                }
                return;
              }
              loadBetMutation.mutate(betCode.trim());
            }}
            disabled={loadBetMutation.isPending || !betCode.trim()}
            style={[styles.loadButton, { backgroundColor: BrandColors.primary }]}
          >
            {loadBetMutation.isPending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              "Load Bet"
            )}
          </Button>
        </Card>
      </View>
    );
  };

  const currentData = activeTab === "open" ? openBets : activeTab === "closed" ? closedBets : userPools;
  const isLoading = activeTab === "pools" ? poolsLoading : betsLoading;
  const isRefetching = activeTab === "pools" ? poolsRefetching : betsRefetching;
  const refetch = activeTab === "pools" ? refetchPools : refetchBets;

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.tabBar, { paddingTop: headerHeight + Spacing.sm }]}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.id}
            style={[
              styles.tab,
              { backgroundColor: theme.backgroundSecondary },
              activeTab === tab.id && { backgroundColor: BrandColors.secondary },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab(tab.id);
            }}
          >
            <Feather
              name={tab.icon}
              size={16}
              color={activeTab === tab.id ? "#FFFFFF" : theme.text}
            />
            <ThemedText
              style={[
                styles.tabLabel,
                activeTab === tab.id && { color: "#FFFFFF" },
              ]}
            >
              {tab.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      {activeTab === "load" ? (
        renderLoadCode()
      ) : (
        <>
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={BrandColors.primary} />
            </View>
          ) : (
            <FlatList
              data={currentData}
              renderItem={activeTab === "pools" ? renderPool : renderBet}
              keyExtractor={(item) => item.id}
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
                  <Feather
                    name={activeTab === "pools" ? "users" : "file-text"}
                    size={48}
                    color={theme.textSecondary}
                  />
                  <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                    {activeTab === "open" && "No open bets"}
                    {activeTab === "closed" && "No closed bets"}
                    {activeTab === "pools" && "No pools joined"}
                  </ThemedText>
                </View>
              }
            />
          )}
        </>
      )}

      <Pressable
        style={[styles.fab, { backgroundColor: BrandColors.primary, bottom: tabBarHeight + Spacing.xl }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          navigation.navigate("BetSlip", { selections: [] });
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
  tabBar: {
    flexDirection: "row",
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.md,
    gap: Spacing.xs,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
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
  betCard: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  betHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  betStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  betStatusText: {
    fontSize: 13,
    fontWeight: "600",
  },
  betDate: {
    fontSize: 12,
  },
  betDetails: {
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  betRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  betLabel: {
    fontSize: 13,
  },
  betValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  aiText: {
    fontSize: 11,
    fontWeight: "600",
  },
  betCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  betCodeLabel: {
    fontSize: 12,
  },
  betCode: {
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "monospace",
  },
  poolCard: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  poolHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  poolTitle: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
  },
  poolStatusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  poolStatusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  poolDescription: {
    fontSize: 13,
    marginBottom: Spacing.sm,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: Spacing.sm,
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  poolStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: Spacing.sm,
  },
  poolStat: {
    alignItems: "center",
  },
  poolStatLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  poolStatValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  poolFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  poolOdds: {
    fontSize: 16,
    fontWeight: "700",
  },
  poolDeadline: {
    fontSize: 12,
  },
  loadCodeContainer: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
  },
  loadCodeCard: {
    padding: Spacing.xl,
    alignItems: "center",
  },
  loadIcon: {
    marginBottom: Spacing.md,
  },
  loadTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: Spacing.xs,
  },
  loadDescription: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: Spacing.xl,
  },
  codeInput: {
    width: "100%",
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 16,
    borderWidth: 1,
    marginBottom: Spacing.lg,
    textAlign: "center",
    fontFamily: "monospace",
  },
  loadButton: {
    width: "100%",
  },
  fab: {
    position: "absolute",
    right: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
});

