import React, { useState, useMemo } from "react";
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
import { apiRequest, queryClient, getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/utils/currency";
import * as WebBrowser from "expo-web-browser";
import type { Transaction } from "@shared/schema";

const MIN_DEPOSIT = 100; // Minimum 100 NGN
const MAX_DEPOSIT = 1000000; // Maximum 1,000,000 NGN
const MIN_WITHDRAW = 100; // Minimum 100 NGN
const MAX_WITHDRAW = 1000000; // Maximum 1,000,000 NGN

type TransactionFilter = "all" | "deposit" | "withdrawal" | "bet" | "win" | "pool_contribution";

export default function WalletModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user, refreshUser } = useAuthContext();
  const [activeTab, setActiveTab] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState("");
  const [transactionFilter, setTransactionFilter] = useState<TransactionFilter>("all");

  const { data: transactions = [], isLoading, refetch } = useQuery<Transaction[]>({
    queryKey: ["/api/transactions", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user?.id) return [];
      const baseUrl = getApiUrl();
      const response = await fetch(`${baseUrl}/api/transactions/${user.id}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch transactions");
      return await response.json();
    },
  });

  const filteredTransactions = useMemo(() => {
    if (transactionFilter === "all") return transactions;
    return transactions.filter(tx => tx.type === transactionFilter);
  }, [transactions, transactionFilter]);

  const depositMutation = useMutation({
    mutationFn: async () => {
      const amountNum = parseFloat(amount);
      if (!amountNum || amountNum <= 0) throw new Error("Please enter a valid amount");
      if (amountNum < MIN_DEPOSIT) throw new Error(`Minimum deposit is ${formatCurrency(MIN_DEPOSIT)}`);
      if (amountNum > MAX_DEPOSIT) throw new Error(`Maximum deposit is ${formatCurrency(MAX_DEPOSIT)}`);
      if (!user) throw new Error("Not logged in");

      // Get user email - you may need to add email to user schema
      const userEmail = (user as any).email || `${user.username}@betfuse.ng`;

      // Initialize Paystack payment
      const response = await apiRequest("POST", "/api/wallet/deposit/initialize", {
        userId: user.id,
        amount: amountNum,
        email: userEmail,
      });
      
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Payment initialization failed" }));
        throw new Error(error.error || "Payment initialization failed");
      }
      
      const paymentData = await response.json();
      
      // Open Paystack payment page
      const result = await WebBrowser.openBrowserAsync(paymentData.authorization_url, {
        showTitle: true,
        enableBarCollapsing: false,
      });
      
      if (result.type === "cancel") {
        throw new Error("Payment cancelled");
      }
      
      // Verify payment after redirect
      const verifyResponse = await apiRequest("GET", `/api/wallet/deposit/verify?reference=${paymentData.reference}`);
      if (!verifyResponse.ok) {
        throw new Error("Payment verification failed");
      }
      
      return await verifyResponse.json();
    },
    onSuccess: (data) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/transactions", user?.id] });
      refetch();
      refreshUser();
      setAmount("");
      Alert.alert("Success", `${formatCurrency(amount)} has been added to your wallet. New balance: ${formatCurrency(data.balance)}`);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message);
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async () => {
      const amountNum = parseFloat(amount);
      if (!amountNum || amountNum <= 0) throw new Error("Please enter a valid amount");
      if (amountNum < MIN_WITHDRAW) throw new Error(`Minimum withdrawal is ${formatCurrency(MIN_WITHDRAW)}`);
      if (amountNum > MAX_WITHDRAW) throw new Error(`Maximum withdrawal is ${formatCurrency(MAX_WITHDRAW)}`);
      if (!user) throw new Error("Not logged in");
      if (amountNum > user.walletBalance) throw new Error(`Insufficient balance. Available: ${formatCurrency(user.walletBalance)}`);

      const response = await apiRequest("POST", "/api/wallet/withdraw", {
        userId: user.id,
        amount: amountNum,
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Withdrawal failed" }));
        throw new Error(error.error || "Withdrawal failed");
      }
      return await response.json();
    },
    onSuccess: (data) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/transactions", user?.id] });
      refetch();
      refreshUser();
      setAmount("");
      Alert.alert("Success", `${formatCurrency(amount)} withdrawal initiated. New balance: ${formatCurrency(data.balance)}`);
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

  const getTransactionLabel = (type: string) => {
    switch (type) {
      case "deposit": return "Deposit";
      case "withdrawal": return "Withdrawal";
      case "bet": return "Bet Placed";
      case "win": return "Bet Won";
      case "pool_contribution": return "Pool Contribution";
      default: return "Transaction";
    }
  };

  const formatDate = (dateString: string | Date) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) {
      const hours = Math.floor(diff / (1000 * 60 * 60));
      if (hours === 0) {
        const minutes = Math.floor(diff / (1000 * 60));
        return minutes <= 1 ? "Just now" : `${minutes}m ago`;
      }
      return `${hours}h ago`;
    }
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
            {formatCurrency(user?.walletBalance || 0)}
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
            {[50, 100, 250, 500].map((amt) => {
              const isDisabled = activeTab === "deposit"
                ? (amt < MIN_DEPOSIT || amt > MAX_DEPOSIT)
                : (amt < MIN_WITHDRAW || amt > MAX_WITHDRAW || amt > (user?.walletBalance || 0));
              
              return (
              <Pressable
                key={amt}
                  style={[
                    styles.quickAmountBtn,
                    {
                      backgroundColor: isDisabled ? theme.backgroundSecondary + "50" : theme.backgroundSecondary,
                      opacity: isDisabled ? 0.5 : 1,
                    },
                  ]}
                onPress={() => {
                    if (isDisabled) return;
                  Haptics.selectionAsync();
                  setAmount(amt.toString());
                }}
                  disabled={isDisabled}
              >
                  <ThemedText
                    style={[
                      styles.quickAmountText,
                      { color: isDisabled ? theme.textDisabled : theme.text },
                    ]}
                  >
                    {formatCurrency(amt)}
                  </ThemedText>
              </Pressable>
              );
            })}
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
            `${activeTab === "deposit" ? "Deposit" : "Withdraw"} ${amount ? formatCurrency(amount) : formatCurrency(0)}`
          )}
        </Button>

        <View style={styles.mockNotice}>
          <Feather name="info" size={14} color={theme.textSecondary} />
          <ThemedText style={[styles.mockText, { color: theme.textSecondary }]}>
            This is a demo wallet. No real money is involved.
          </ThemedText>
        </View>

        <View style={styles.historySection}>
          <View style={styles.historyHeader}>
          <ThemedText style={styles.sectionTitle}>Transaction History</ThemedText>
            {transactions.length > 0 && (
              <ThemedText style={[styles.transactionCount, { color: theme.textSecondary }]}>
                {filteredTransactions.length} {filteredTransactions.length === 1 ? "transaction" : "transactions"}
              </ThemedText>
            )}
          </View>

          {transactions.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterContainer}
            >
              {(["all", "deposit", "withdrawal", "bet", "win", "pool_contribution"] as TransactionFilter[]).map((filter) => (
                <Pressable
                  key={filter}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: transactionFilter === filter ? BrandColors.secondary : theme.backgroundSecondary,
                      borderColor: transactionFilter === filter ? BrandColors.secondary : theme.border,
                    },
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setTransactionFilter(filter);
                  }}
                >
                  <ThemedText
                    style={[
                      styles.filterChipText,
                      {
                        color: transactionFilter === filter ? "#FFFFFF" : theme.text,
                        fontWeight: transactionFilter === filter ? "600" : "400",
                      },
                    ]}
                  >
                    {filter === "all" ? "All" : getTransactionLabel(filter)}
                  </ThemedText>
                </Pressable>
              ))}
            </ScrollView>
          )}
          
          {isLoading ? (
            <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={BrandColors.primary} />
            </View>
          ) : filteredTransactions.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Feather name="inbox" size={32} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                {transactionFilter === "all" ? "No transactions yet" : `No ${getTransactionLabel(transactionFilter).toLowerCase()}s found`}
              </ThemedText>
            </View>
          ) : (
            <View style={styles.transactionsList}>
              {filteredTransactions.map((tx) => (
              <Card key={tx.id} elevation={1} style={styles.txCard}>
                <View style={styles.txLeft}>
                    <View style={[
                      styles.txIconContainer,
                      {
                        backgroundColor: tx.amount > 0
                          ? BrandColors.primary + "20"
                          : BrandColors.error + "20",
                      },
                    ]}>
                    <Feather
                      name={getTransactionIcon(tx.type) as any}
                      size={18}
                      color={getTransactionColor(tx.type, tx.amount)}
                    />
                  </View>
                  <View style={styles.txInfo}>
                      <ThemedText style={styles.txDescription}>
                        {getTransactionLabel(tx.type)}
                      </ThemedText>
                      {tx.description && tx.description !== getTransactionLabel(tx.type) && (
                        <ThemedText style={[styles.txSubDescription, { color: theme.textSecondary }]}>
                          {tx.description}
                        </ThemedText>
                      )}
                    <ThemedText style={[styles.txDate, { color: theme.textSecondary }]}>
                      {formatDate(tx.createdAt)}
                    </ThemedText>
                  </View>
                </View>
                  <View style={styles.txRight}>
                <ThemedText
                  style={[styles.txAmount, { color: getTransactionColor(tx.type, tx.amount) }]}
                >
                  {tx.amount >= 0 ? "+" : ""}{formatCurrency(Math.abs(tx.amount))}
                </ThemedText>
                    {tx.balanceAfter !== undefined && (
                      <ThemedText style={[styles.txBalance, { color: theme.textSecondary }]}>
                        Balance: {formatCurrency(tx.balanceAfter)}
                      </ThemedText>
                    )}
                  </View>
              </Card>
              ))}
            </View>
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
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  transactionCount: {
    fontSize: 12,
  },
  filterContainer: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
  },
  loadingContainer: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
  },
  emptyHistory: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyText: {
    fontSize: 14,
  },
  transactionsList: {
    gap: Spacing.sm,
  },
  txCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
  },
  txLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
  },
  txIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  txInfo: {
    flex: 1,
  },
  txDescription: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
  },
  txSubDescription: {
    fontSize: 12,
    marginBottom: 2,
  },
  txDate: {
    fontSize: 11,
    marginTop: 2,
  },
  txRight: {
    alignItems: "flex-end",
  },
  txAmount: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  txBalance: {
    fontSize: 11,
  },
});
