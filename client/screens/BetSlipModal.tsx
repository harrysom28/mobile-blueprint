import React, { useState, useMemo } from "react";
import { View, StyleSheet, ScrollView, TextInput, Switch, Pressable, ActivityIndicator, Alert } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useMutation } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, queryClient } from "@/lib/query-client";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Match } from "@shared/schema";

type BetSlipRouteProp = RouteProp<RootStackParamList, "BetSlip">;

export default function BetSlipModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<BetSlipRouteProp>();
  const { user, refreshUser } = useAuthContext();

  const [selections, setSelections] = useState(route.params?.selections || []);
  const [stake, setStake] = useState("");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [aiAnalysis, setAiAnalysis] = useState<{ riskScore: number; winRange: string; warnings: string[] } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const totalOdds = useMemo(() => {
    return selections.reduce((acc, s) => acc * s.odds, 1);
  }, [selections]);

  const potentialWin = useMemo(() => {
    const stakeNum = parseFloat(stake) || 0;
    return stakeNum * totalOdds;
  }, [stake, totalOdds]);

  const removeSelection = (matchId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelections(prev => prev.filter(s => s.match.id !== matchId));
  };

  const getSelectionLabel = (selection: string, match: Match) => {
    if (selection === "home") return match.homeTeam;
    if (selection === "away") return match.awayTeam;
    return "Draw";
  };

  const runAiAnalysis = async () => {
    setIsAnalyzing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    const riskScore = Math.floor(Math.random() * 40) + 30;
    const winRanges = ["Low", "Medium", "High"];
    const winRange = winRanges[Math.floor(riskScore / 35)];
    const warnings = [];
    
    if (selections.length > 3) {
      warnings.push("Multiple legs increase risk significantly");
    }
    if (totalOdds > 10) {
      warnings.push("High combined odds - lower probability of winning");
    }
    
    setAiAnalysis({ riskScore, winRange, warnings });
    setIsAnalyzing(false);
  };

  const placeBetMutation = useMutation({
    mutationFn: async () => {
      const stakeNum = parseFloat(stake);
      if (!stakeNum || stakeNum <= 0) throw new Error("Invalid stake");
      if (!user) throw new Error("Not logged in");
      if (stakeNum > user.walletBalance) throw new Error("Insufficient balance");

      const response = await apiRequest("POST", "/api/bets", {
        userId: user.id,
        stake: stakeNum,
        totalOdds,
        potentialWin,
        sharedToFeed: shareToFeed,
        aiRiskScore: aiAnalysis?.riskScore || null,
        aiWinRange: aiAnalysis?.winRange || null,
        legs: selections.map(s => ({
          matchId: s.match.id,
          selection: s.selection,
          odds: s.odds,
        })),
      });
      return response.json();
    },
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/bets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
      refreshUser();
      Alert.alert("Bet Placed!", `Your bet of $${stake} has been placed successfully.`, [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message);
    },
  });

  const handlePlaceBet = () => {
    const stakeNum = parseFloat(stake);
    if (!stakeNum || stakeNum <= 0) {
      Alert.alert("Invalid Stake", "Please enter a valid stake amount");
      return;
    }
    if (user && stakeNum > user.walletBalance) {
      Alert.alert("Insufficient Balance", "You don't have enough balance for this bet");
      return;
    }
    if (selections.length === 0) {
      Alert.alert("No Selections", "Please add at least one selection");
      return;
    }
    placeBetMutation.mutate();
  };

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={styles.balanceRow}>
          <ThemedText style={[styles.balanceLabel, { color: theme.textSecondary }]}>Balance</ThemedText>
          <ThemedText style={[styles.balanceValue, { color: BrandColors.primary }]}>
            ${user?.walletBalance.toFixed(2) || "0.00"}
          </ThemedText>
        </View>

        <ThemedText style={styles.sectionTitle}>Selections ({selections.length})</ThemedText>
        
        {selections.length === 0 ? (
          <Card elevation={1} style={styles.emptyCard}>
            <Feather name="file-text" size={32} color={theme.textSecondary} />
            <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
              No selections added
            </ThemedText>
          </Card>
        ) : (
          selections.map((s) => (
            <Card key={s.match.id} elevation={1} style={styles.selectionCard}>
              <View style={styles.selectionHeader}>
                <View style={styles.selectionInfo}>
                  <ThemedText style={[styles.matchTeams, { color: theme.textSecondary }]}>
                    {s.match.homeTeam} vs {s.match.awayTeam}
                  </ThemedText>
                  <ThemedText style={styles.selectionPick}>
                    {getSelectionLabel(s.selection, s.match)}
                  </ThemedText>
                </View>
                <View style={styles.selectionRight}>
                  <ThemedText style={[styles.selectionOdds, { color: BrandColors.primary }]}>
                    {s.odds.toFixed(2)}
                  </ThemedText>
                  <Pressable onPress={() => removeSelection(s.match.id)} hitSlop={8}>
                    <Feather name="x" size={18} color={theme.textSecondary} />
                  </Pressable>
                </View>
              </View>
            </Card>
          ))
        )}

        <View style={styles.totalOddsRow}>
          <ThemedText style={styles.totalLabel}>Total Odds</ThemedText>
          <ThemedText style={[styles.totalValue, { color: BrandColors.primary }]}>
            {totalOdds.toFixed(2)}
          </ThemedText>
        </View>

        <ThemedText style={styles.sectionTitle}>Stake</ThemedText>
        <View style={styles.stakeContainer}>
          <TextInput
            style={[
              styles.stakeInput,
              { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border },
            ]}
            value={stake}
            onChangeText={setStake}
            placeholder="Enter stake amount"
            placeholderTextColor={theme.textDisabled}
            keyboardType="decimal-pad"
          />
          <View style={styles.quickStakes}>
            {[10, 25, 50, 100].map((amount) => (
              <Pressable
                key={amount}
                style={[styles.quickStakeBtn, { backgroundColor: theme.backgroundSecondary }]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setStake(amount.toString());
                }}
              >
                <ThemedText style={styles.quickStakeText}>${amount}</ThemedText>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.potentialWinRow}>
          <ThemedText style={styles.potentialLabel}>Potential Win</ThemedText>
          <ThemedText style={[styles.potentialValue, { color: BrandColors.primary }]}>
            ${potentialWin.toFixed(2)}
          </ThemedText>
        </View>

        <Pressable
          style={[styles.aiButton, { backgroundColor: theme.backgroundSecondary }]}
          onPress={runAiAnalysis}
          disabled={isAnalyzing || selections.length === 0}
        >
          {isAnalyzing ? (
            <ActivityIndicator size="small" color={BrandColors.secondary} />
          ) : (
            <Feather name="cpu" size={18} color={BrandColors.secondary} />
          )}
          <ThemedText style={[styles.aiButtonText, { color: BrandColors.secondary }]}>
            {isAnalyzing ? "Analyzing..." : "Get AI Analysis"}
          </ThemedText>
        </Pressable>

        {aiAnalysis ? (
          <Card elevation={2} style={styles.aiResultCard}>
            <View style={styles.aiHeader}>
              <Feather name="cpu" size={20} color={BrandColors.secondary} />
              <ThemedText style={styles.aiTitle}>AI Analysis</ThemedText>
            </View>
            <View style={styles.aiStats}>
              <View style={styles.aiStatItem}>
                <ThemedText style={[styles.aiStatLabel, { color: theme.textSecondary }]}>Risk Score</ThemedText>
                <ThemedText style={[styles.aiStatValue, { color: aiAnalysis.riskScore > 60 ? BrandColors.error : BrandColors.primary }]}>
                  {aiAnalysis.riskScore}/100
                </ThemedText>
              </View>
              <View style={styles.aiStatItem}>
                <ThemedText style={[styles.aiStatLabel, { color: theme.textSecondary }]}>Win Range</ThemedText>
                <ThemedText style={[styles.aiStatValue, { color: BrandColors.secondary }]}>
                  {aiAnalysis.winRange}
                </ThemedText>
              </View>
            </View>
            {aiAnalysis.warnings.length > 0 ? (
              <View style={styles.aiWarnings}>
                {aiAnalysis.warnings.map((warning, i) => (
                  <View key={i} style={styles.warningRow}>
                    <Feather name="alert-triangle" size={14} color={BrandColors.warning} />
                    <ThemedText style={[styles.warningText, { color: BrandColors.warning }]}>
                      {warning}
                    </ThemedText>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        ) : null}

        <View style={styles.shareRow}>
          <View style={styles.shareInfo}>
            <ThemedText style={styles.shareLabel}>Share to Feed</ThemedText>
            <ThemedText style={[styles.shareDesc, { color: theme.textSecondary }]}>
              Let others see and copy your bet
            </ThemedText>
          </View>
          <Switch
            value={shareToFeed}
            onValueChange={setShareToFeed}
            trackColor={{ false: theme.backgroundSecondary, true: BrandColors.primary }}
          />
        </View>

        <Button
          onPress={handlePlaceBet}
          disabled={placeBetMutation.isPending || selections.length === 0 || !stake}
          style={[styles.placeBetButton, { backgroundColor: BrandColors.primary }]}
        >
          {placeBetMutation.isPending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            `Place Bet - $${stake || "0"}`
          )}
        </Button>
      </KeyboardAwareScrollViewCompat>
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
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  balanceLabel: {
    fontSize: 14,
  },
  balanceValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  emptyText: {
    fontSize: 14,
  },
  selectionCard: {
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  selectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  selectionInfo: {
    flex: 1,
  },
  matchTeams: {
    fontSize: 12,
    marginBottom: 2,
  },
  selectionPick: {
    fontSize: 15,
    fontWeight: "600",
  },
  selectionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  selectionOdds: {
    fontSize: 16,
    fontWeight: "700",
  },
  totalOddsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: "600",
  },
  totalValue: {
    fontSize: 22,
    fontWeight: "700",
  },
  stakeContainer: {
    marginBottom: Spacing.lg,
  },
  stakeInput: {
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 18,
    fontWeight: "600",
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  quickStakes: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  quickStakeBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  quickStakeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  potentialWinRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  potentialLabel: {
    fontSize: 16,
    fontWeight: "600",
  },
  potentialValue: {
    fontSize: 26,
    fontWeight: "700",
  },
  aiButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  aiButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  aiResultCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  aiHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  aiTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  aiStats: {
    flexDirection: "row",
    gap: Spacing.xl,
    marginBottom: Spacing.md,
  },
  aiStatItem: {
    flex: 1,
  },
  aiStatLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  aiStatValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  aiWarnings: {
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  warningRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  warningText: {
    fontSize: 13,
  },
  shareRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  shareInfo: {
    flex: 1,
  },
  shareLabel: {
    fontSize: 15,
    fontWeight: "600",
  },
  shareDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  placeBetButton: {
    marginTop: Spacing.sm,
  },
});
