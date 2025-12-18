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
      const amount = parseFloat(contribution);
      if (!amount || amount < pool.minContribution) {
        throw new Error(`Minimum contribution is $${pool.minContribution}`);
      }
      if (!user) throw new Error("Not logged in");
      if (amount > user.walletBalance) throw new Error("Insufficient balance");

      await apiRequest("POST", `/api/pools/${pool.id}/contribute`, {
        userId: user.id,
        amount,
      });
    },
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/pools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
      refreshUser();
      Alert.alert("Joined Pool!", `You contributed $${contribution} to the pool`, [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message);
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

        <View style={[styles.timerCard, { backgroundColor: BrandColors.accent + "20" }]}>
          <Feather name="clock" size={20} color={BrandColors.accent} />
          <View style={styles.timerInfo}>
            <ThemedText style={[styles.timerLabel, { color: BrandColors.accent }]}>Closes In</ThemedText>
            <ThemedText style={[styles.timerValue, { color: BrandColors.accent }]}>{timeRemaining}</ThemedText>
          </View>
        </View>

        <Card elevation={2} style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <ThemedText style={styles.progressTitle}>Pool Progress</ThemedText>
            <ThemedText style={[styles.progressPercent, { color: BrandColors.primary }]}>
              {progress.toFixed(0)}%
            </ThemedText>
          </View>
          <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: BrandColors.primary, width: `${Math.min(progress, 100)}%` },
              ]}
            />
          </View>
          <View style={styles.progressDetails}>
            <View style={styles.progressItem}>
              <ThemedText style={[styles.progressItemLabel, { color: theme.textSecondary }]}>Raised</ThemedText>
              <ThemedText style={styles.progressItemValue}>${pool.currentAmount.toFixed(0)}</ThemedText>
            </View>
            <View style={styles.progressItem}>
              <ThemedText style={[styles.progressItemLabel, { color: theme.textSecondary }]}>Target</ThemedText>
              <ThemedText style={styles.progressItemValue}>${pool.targetAmount.toFixed(0)}</ThemedText>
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
              <ThemedText style={[styles.oddsValue, { color: BrandColors.primary }]}>
                {pool.totalOdds.toFixed(2)}x
              </ThemedText>
            </View>
            <View style={styles.oddsItem}>
              <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>Potential Pool Win</ThemedText>
              <ThemedText style={[styles.oddsValue, { color: BrandColors.primary }]}>
                ${(pool.targetAmount * pool.totalOdds).toFixed(0)}
              </ThemedText>
            </View>
          </View>
        </Card>

        <View style={styles.contributeSection}>
          <ThemedText style={styles.sectionTitle}>Join This Pool</ThemedText>
          
          <View style={styles.balanceRow}>
            <ThemedText style={[styles.balanceLabel, { color: theme.textSecondary }]}>Your Balance</ThemedText>
            <ThemedText style={[styles.balanceValue, { color: BrandColors.primary }]}>
              ${user?.walletBalance.toFixed(2) || "0.00"}
            </ThemedText>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
              value={contribution}
              onChangeText={setContribution}
              placeholder={`Min: $${pool.minContribution}`}
              placeholderTextColor={theme.textDisabled}
              keyboardType="decimal-pad"
            />
          </View>

          <View style={styles.quickContributions}>
            {[pool.minContribution, pool.minContribution * 2, pool.minContribution * 5].map((amount) => (
              <Pressable
                key={amount}
                style={[styles.quickBtn, { backgroundColor: theme.backgroundSecondary }]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setContribution(amount.toString());
                }}
              >
                <ThemedText style={styles.quickBtnText}>${amount}</ThemedText>
              </Pressable>
            ))}
          </View>

          <View style={styles.sharePreview}>
            <ThemedText style={[styles.shareLabel, { color: theme.textSecondary }]}>
              Your potential share of winnings:
            </ThemedText>
            <ThemedText style={[styles.shareValue, { color: BrandColors.primary }]}>
              ${((parseFloat(contribution) || 0) / pool.targetAmount * pool.targetAmount * pool.totalOdds).toFixed(2)}
            </ThemedText>
          </View>
        </View>

        <Button
          onPress={() => contributeMutation.mutate()}
          disabled={contributeMutation.isPending || timeRemaining === "Closed"}
          style={[styles.joinButton, { backgroundColor: BrandColors.secondary }]}
        >
          {contributeMutation.isPending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : timeRemaining === "Closed" ? (
            "Pool Closed"
          ) : (
            `Contribute $${contribution}`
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
    padding: Spacing.md,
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
    fontSize: 20,
    fontWeight: "700",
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
    fontSize: 22,
    fontWeight: "700",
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
    fontSize: 18,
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
    borderRadius: BorderRadius.sm,
    alignItems: "center",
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
    fontSize: 18,
    fontWeight: "700",
  },
  joinButton: {
    marginTop: Spacing.sm,
  },
});
