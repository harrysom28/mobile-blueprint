import React, { useState } from "react";
import { View, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator, Alert, FlatList } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, queryClient } from "@/lib/query-client";
import type { Transaction } from "@shared/schema";

export default function WalletModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user, refreshUser } = useAuthContext();
  const [activeTab, setActiveTab] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState("");

  const { data: transactions = [], isLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/transactions", user?.id],
    enabled: !!user?.id,
  });

  const depositMutation = useMutation({
    mutationFn: async () => {
      const amountNum = parseFloat(amount);
      if (!amountNum || amountNum <= 0) throw new Error("Invalid amount");
      if (!user) throw new Error("Not logged in");

      await apiRequest("POST", "/api/wallet/deposit", {
        userId: user.id,
        amount: amountNum,
      });
    },
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      refreshUser();
      setAmount("");
      Alert.alert("Success", `$${amount} has been added to your wallet`);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message);
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async () => {
      const amountNum = parseFloat(amount);
      if (!amountNum || amountNum <= 0) throw new Error("Invalid amount");
      if (!user) throw new Error("Not logged in");
      if (amountNum > user.walletBalance) throw new Error("Insufficient balance");

      await apiRequest("POST", "/api/wallet/withdraw", {
        userId: user.id,
        amount: amountNum,
      });
    },
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      refreshUser();
      setAmount("");
      Alert.alert("Success", `$${amount} withdrawal initiated`);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message);
    },
  });

  const handleAction = () => {
    if (activeTab === "deposit") {
      depositMutation.mutate();
    } else {
      withdrawMutation.mutate();
    }
  };

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case "deposit": return "arrow-down-circle";
      case "withdrawal": return "arrow-up-circle";
      case "bet": return "file-text";
      case "win": return "award";
      case "pool_contribution": return "users";
      default: return "activity";
    }
  };

  const getTransactionColor = (type: string, amount: number) => {
    if (amount > 0) return BrandColors.primary;
    return BrandColors.error;
  };

  const formatDate = (dateString: string | Date) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={styles.balanceCard}>
          <ThemedText style={[styles.balanceLabel, { color: theme.textSecondary }]}>
            Available Balance
          </ThemedText>
          <ThemedText style={[styles.balanceAmount, { color: BrandColors.primary }]}>
            ${user?.walletBalance.toFixed(2) || "0.00"}
          </ThemedText>
        </View>

        <View style={styles.tabContainer}>
          <Pressable
            style={[
              styles.tab,
              activeTab === "deposit" && { backgroundColor: BrandColors.primary },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("deposit");
            }}
          >
            <Feather
              name="arrow-down-circle"
              size={18}
              color={activeTab === "deposit" ? "#FFFFFF" : theme.text}
            />
            <ThemedText
              style={[
                styles.tabText,
                activeTab === "deposit" && { color: "#FFFFFF" },
              ]}
            >
              Deposit
            </ThemedText>
          </Pressable>
          <Pressable
            style={[
              styles.tab,
              activeTab === "withdraw" && { backgroundColor: BrandColors.secondary },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("withdraw");
            }}
          >
            <Feather
              name="arrow-up-circle"
              size={18}
              color={activeTab === "withdraw" ? "#FFFFFF" : theme.text}
            />
            <ThemedText
              style={[
                styles.tabText,
                activeTab === "withdraw" && { color: "#FFFFFF" },
              ]}
            >
              Withdraw
            </ThemedText>
          </Pressable>
        </View>

        <View style={styles.amountSection}>
          <ThemedText style={styles.sectionTitle}>
            {activeTab === "deposit" ? "Deposit Amount" : "Withdraw Amount"}
          </ThemedText>
          <TextInput
            style={[
              styles.amountInput,
              { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border },
            ]}
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            placeholderTextColor={theme.textDisabled}
            keyboardType="decimal-pad"
          />
          <View style={styles.quickAmounts}>
            {[50, 100, 250, 500].map((amt) => (
              <Pressable
                key={amt}
                style={[styles.quickAmountBtn, { backgroundColor: theme.backgroundSecondary }]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setAmount(amt.toString());
                }}
              >
                <ThemedText style={styles.quickAmountText}>${amt}</ThemedText>
              </Pressable>
            ))}
          </View>
        </View>

        <Button
          onPress={handleAction}
          disabled={depositMutation.isPending || withdrawMutation.isPending || !amount}
          style={[
            styles.actionButton,
            { backgroundColor: activeTab === "deposit" ? BrandColors.primary : BrandColors.secondary },
          ]}
        >
          {depositMutation.isPending || withdrawMutation.isPending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            `${activeTab === "deposit" ? "Deposit" : "Withdraw"} $${amount || "0"}`
          )}
        </Button>

        <View style={styles.mockNotice}>
          <Feather name="info" size={14} color={theme.textSecondary} />
          <ThemedText style={[styles.mockText, { color: theme.textSecondary }]}>
            This is a demo wallet. No real money is involved.
          </ThemedText>
        </View>

        <View style={styles.historySection}>
          <ThemedText style={styles.sectionTitle}>Transaction History</ThemedText>
          
          {isLoading ? (
            <ActivityIndicator size="small" color={BrandColors.primary} />
          ) : transactions.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Feather name="inbox" size={32} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No transactions yet
              </ThemedText>
            </View>
          ) : (
            transactions.slice(0, 10).map((tx) => (
              <Card key={tx.id} elevation={1} style={styles.txCard}>
                <View style={styles.txLeft}>
                  <View style={[styles.txIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
                    <Feather
                      name={getTransactionIcon(tx.type) as any}
                      size={18}
                      color={getTransactionColor(tx.type, tx.amount)}
                    />
                  </View>
                  <View style={styles.txInfo}>
                    <ThemedText style={styles.txDescription}>{tx.description}</ThemedText>
                    <ThemedText style={[styles.txDate, { color: theme.textSecondary }]}>
                      {formatDate(tx.createdAt)}
                    </ThemedText>
                  </View>
                </View>
                <ThemedText
                  style={[styles.txAmount, { color: getTransactionColor(tx.type, tx.amount) }]}
                >
                  {tx.amount >= 0 ? "+" : ""}${Math.abs(tx.amount).toFixed(2)}
                </ThemedText>
              </Card>
            ))
          )}
        </View>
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
  balanceCard: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  balanceLabel: {
    fontSize: 14,
    marginBottom: Spacing.xs,
  },
  balanceAmount: {
    fontSize: 42,
    fontWeight: "700",
  },
  tabContainer: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: "transparent",
    gap: Spacing.sm,
  },
  tabText: {
    fontSize: 15,
    fontWeight: "600",
  },
  amountSection: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  amountInput: {
    height: 60,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  quickAmounts: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  quickAmountBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  quickAmountText: {
    fontSize: 14,
    fontWeight: "600",
  },
  actionButton: {
    marginBottom: Spacing.md,
  },
  mockNotice: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  mockText: {
    fontSize: 12,
  },
  historySection: {
    marginTop: Spacing.lg,
  },
  emptyHistory: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyText: {
    fontSize: 14,
  },
  txCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  txLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
  },
  txIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  txInfo: {
    flex: 1,
  },
  txDescription: {
    fontSize: 14,
    fontWeight: "500",
  },
  txDate: {
    fontSize: 12,
    marginTop: 2,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: "700",
  },
});
