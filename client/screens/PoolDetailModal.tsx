import React, { useState, useEffect } from "react";
import { View, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator, Alert } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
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
import { formatCurrency } from "@/utils/currency";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type PoolDetailRouteProp = RouteProp<RootStackParamList, "PoolDetail">;

export default function PoolDetailModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<PoolDetailRouteProp>();
  const { user, refreshUser } = useAuthContext();
  const { pool } = route.params;

  const [contribution, setContribution] = useState(pool.minContribution.toString());
  const [timeRemaining, setTimeRemaining] = useState("");

  // Calculate potential share based on contribution
  // If pool reaches target, user's share = (contribution / target) * (target * odds) = contribution * odds
  const contributionAmount = parseFloat(contribution) || 0;
  const potentialShare = contributionAmount * pool.totalOdds;
  
  // Calculate smart contribution amounts based on potential share
  const getQuickAmounts = () => {
    const min = pool.minContribution;
    const target = pool.targetAmount;
    const current = pool.currentAmount;
    const remaining = target - current;
    
    // Option 1: Minimum contribution
    const option1 = min;
    
    // Option 2: 25% of remaining needed
    const option2 = Math.max(min, Math.min(remaining * 0.25, user?.walletBalance || 0));
    
    // Option 3: 50% of remaining needed (or max contribution if set)
    const option3 = pool.maxContribution 
      ? Math.min(pool.maxContribution, remaining, user?.walletBalance || 0)
      : Math.max(min, Math.min(remaining * 0.5, user?.walletBalance || 0));
    
    return [option1, option2, option3].filter(amt => amt >= min && amt <= (user?.walletBalance || 0));
  };
  
  const quickAmounts = getQuickAmounts();

  useEffect(() => {
    const updateTimer = () => {
      const deadline = new Date(pool.deadline);
      const now = new Date();
      const diff = deadline.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeRemaining("Closed");
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (hours > 24) {
        setTimeRemaining(`${Math.floor(hours / 24)}d ${hours % 24}h ${minutes}m`);
      } else {
        setTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [pool.deadline]);

  const contributeMutation = useMutation({
    mutationFn: async () => {
      console.log("Contribute mutation started", { poolId: pool.id, userId: user?.id, contribution });
      
      const amount = parseFloat(contribution);
      if (!amount || amount < pool.minContribution) {
        throw new Error(`Minimum contribution is ${formatCurrency(pool.minContribution)}`);
      }
      if (!user) throw new Error("Not logged in");
      if (amount > user.walletBalance) throw new Error("Insufficient balance");

      const contributeData = {
        userId: user.id,
        amount,
      };
      
      console.log("Sending contribution request", { url: `/api/pools/${pool.id}/contribute`, data: contributeData });
      
      const response = await apiRequest("POST", `/api/pools/${pool.id}/contribute`, contributeData);
      const data = await response.json();
      console.log("Contribution response", data);
      
      return data;
    },
    onSuccess: (data) => {
      console.log("Contribution successful", data);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/pools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
      refreshUser();
      
      // Use window.alert for web compatibility
      if (typeof window !== "undefined" && window.alert) {
        window.alert(`Joined Pool! You contributed ${formatCurrency(contribution)} to the pool`);
        navigation.goBack();
      } else {
        Alert.alert("Joined Pool!", `You contributed ${formatCurrency(contribution)} to the pool`, [
          { text: "OK", onPress: () => navigation.goBack() },
        ]);
      }
    },
    onError: (error: Error) => {
      console.error("Contribute to pool error:", error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message || "Failed to contribute to pool");
    },
  });

  const progress = (pool.currentAmount / pool.targetAmount) * 100;

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={styles.header}>
          <ThemedText style={styles.title}>{pool.title}</ThemedText>
          {pool.description ? (
            <ThemedText style={[styles.description, { color: theme.textSecondary }]}>
              {pool.description}
            </ThemedText>
          ) : null}
        </View>

        <Card elevation={1} style={[styles.timerCard, { backgroundColor: theme.backgroundSecondary }]}>
          <Feather name="clock" size={24} color="#FF6B35" />
          <View style={styles.timerInfo}>
            <ThemedText style={[styles.timerLabel, { color: theme.textSecondary }]}>Closes In</ThemedText>
            <ThemedText style={[styles.timerValue, { color: "#FF6B35" }]}>{timeRemaining}</ThemedText>
          </View>
        </Card>

        <Card elevation={2} style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <ThemedText style={styles.progressTitle}>Pool Progress</ThemedText>
            <ThemedText style={[styles.progressPercent, { color: BrandColors.success }]}>
              {progress.toFixed(0)}%
            </ThemedText>
          </View>
          <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: BrandColors.success, width: `${Math.min(progress, 100)}%` },
              ]}
            />
          </View>
          <View style={styles.progressDetails}>
            <View style={styles.progressItem}>
              <ThemedText style={[styles.progressItemLabel, { color: theme.textSecondary }]}>Raised</ThemedText>
              <ThemedText style={styles.progressItemValue}>{formatCurrency(pool.currentAmount, 0)}</ThemedText>
            </View>
            <View style={styles.progressItem}>
              <ThemedText style={[styles.progressItemLabel, { color: theme.textSecondary }]}>Target</ThemedText>
              <ThemedText style={styles.progressItemValue}>{formatCurrency(pool.targetAmount, 0)}</ThemedText>
            </View>
            <View style={styles.progressItem}>
              <ThemedText style={[styles.progressItemLabel, { color: theme.textSecondary }]}>Participants</ThemedText>
              <ThemedText style={styles.progressItemValue}>{pool.participantCount}</ThemedText>
            </View>
          </View>
        </Card>

        <Card elevation={1} style={styles.oddsCard}>
          <View style={styles.oddsRow}>
            <View style={styles.oddsItem}>
              <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>Pool Odds</ThemedText>
              <ThemedText style={[styles.oddsValue, { color: BrandColors.success }]}>
                {pool.totalOdds.toFixed(2)}x
              </ThemedText>
            </View>
            <View style={styles.oddsItem}>
              <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>Potential Pool Win</ThemedText>
              <ThemedText style={[styles.oddsValue, { color: BrandColors.success }]}>
                {formatCurrency(pool.targetAmount * pool.totalOdds, 0)}
              </ThemedText>
            </View>
          </View>
        </Card>

        <View style={styles.contributeSection}>
          <ThemedText style={styles.sectionTitle}>Join This Pool</ThemedText>
          
          <View style={styles.balanceRow}>
            <ThemedText style={[styles.balanceLabel, { color: theme.textSecondary }]}>Your Balance</ThemedText>
            <ThemedText style={[styles.balanceValue, { color: BrandColors.primary }]}>
              {formatCurrency(user?.walletBalance || 0)}
            </ThemedText>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
              value={contribution}
              onChangeText={(text) => {
                // Allow only numbers and one decimal point
                const cleaned = text.replace(/[^0-9.]/g, '');
                const parts = cleaned.split('.');
                if (parts.length > 2) return; // Only allow one decimal point
                if (parts[1] && parts[1].length > 2) return; // Max 2 decimal places
                setContribution(cleaned);
              }}
              placeholder={`Min: ${formatCurrency(pool.minContribution)}`}
              placeholderTextColor={theme.textDisabled}
              keyboardType="decimal-pad"
            />
          </View>

          {quickAmounts.length > 0 && (
          <View style={styles.quickContributions}>
              {quickAmounts.map((amount, index) => (
              <Pressable
                  key={index}
                  style={[
                    styles.quickBtn, 
                    { 
                      backgroundColor: theme.backgroundSecondary,
                      borderWidth: Math.abs(contributionAmount - amount) < 0.01 ? 1.5 : 0,
                      borderColor: BrandColors.success,
                    }
                  ]}
                onPress={() => {
                  Haptics.selectionAsync();
                    setContribution(amount.toFixed(2));
                }}
              >
                  <ThemedText style={styles.quickBtnText}>{formatCurrency(amount)}</ThemedText>
              </Pressable>
            ))}
          </View>
          )}

          <View style={styles.sharePreview}>
            <ThemedText style={[styles.shareLabel, { color: theme.textSecondary }]}>
              Your potential share of winnings:
            </ThemedText>
            <ThemedText style={[styles.shareValue, { color: BrandColors.success }]}>
              {formatCurrency(potentialShare)}
            </ThemedText>
          </View>
        </View>

        <Button
          onPress={() => {
            console.log("Contribute button pressed", { contribution, poolId: pool.id, userId: user?.id });
            contributeMutation.mutate();
          }}
          disabled={contributeMutation.isPending || timeRemaining === "Closed"}
          style={[styles.joinButton, { backgroundColor: BrandColors.secondary }]}
        >
          {contributeMutation.isPending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : timeRemaining === "Closed" ? (
            "Pool Closed"
          ) : (
            `Contribute ${formatCurrency(contributionAmount)}`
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
  header: {
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: Spacing.xs,
  },
  description: {
    fontSize: 14,
  },
  timerCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  timerInfo: {
    flex: 1,
  },
  timerLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  timerValue: {
    fontSize: 24,
    fontWeight: "700",
    marginTop: 2,
  },
  progressCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  progressTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  progressPercent: {
    fontSize: 18,
    fontWeight: "700",
  },
  progressBar: {
    height: 12,
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: Spacing.md,
  },
  progressFill: {
    height: "100%",
    borderRadius: 6,
  },
  progressDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  progressItem: {
    alignItems: "center",
  },
  progressItemLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  progressItemValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  oddsCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  oddsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  oddsItem: {
    alignItems: "center",
  },
  oddsLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  oddsValue: {
    fontSize: 28,
    fontWeight: "700",
    marginTop: 4,
  },
  contributeSection: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  balanceLabel: {
    fontSize: 14,
  },
  balanceValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  inputRow: {
    marginBottom: Spacing.sm,
  },
  input: {
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
    borderWidth: 1,
  },
  quickContributions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  quickBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
  },
  quickBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  sharePreview: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  shareLabel: {
    fontSize: 13,
  },
  shareValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  joinButton: {
    marginTop: Spacing.sm,
  },
});
