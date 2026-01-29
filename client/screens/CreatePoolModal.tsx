import React, { useState, useMemo } from "react";
import { View, StyleSheet, TextInput, ActivityIndicator, Alert, Pressable, ScrollView } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useMutation, useQuery } from "@tanstack/react-query";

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
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Match, Bet } from "@shared/schema";

type BetSource = "existing" | "new_betslip" | "new_selection";

const getSportIcon = (sport: string): string => {
  switch (sport) {
    case "Football": return "⚽";
    case "Basketball": return "🏀";
    case "Tennis": return "🎾";
    case "Cricket": return "🏏";
    case "All": return "🏆";
    default: return "🏆";
  }
};

type CreatePoolRouteProp = RouteProp<RootStackParamList, "CreatePool">;

export default function CreatePoolModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<CreatePoolRouteProp>();
  const { user } = useAuthContext();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [minContribution, setMinContribution] = useState("10");
  const [hoursUntilDeadline, setHoursUntilDeadline] = useState("24");
  const [betSource, setBetSource] = useState<BetSource>("new_selection");
  const [selectedBet, setSelectedBet] = useState<Bet | null>(null);
  const [selectedSelections, setSelectedSelections] = useState<{ match: Match; selection: string; odds: number }[]>([]);

  // Update selections when route params change (only from BetSlip, not from HomeScreen)
  React.useEffect(() => {
    // Only accept selections if they come from BetSlip (when returnToPool is true)
    // This prevents HomeScreen selections from interfering with pool selections
    if (route.params?.selections && route.params.selections.length > 0) {
      // Check if this is from BetSlip by checking if we're already in new_betslip mode
      // or if we should switch to new_betslip
      setSelectedSelections(route.params.selections);
      setBetSource("new_betslip"); // Auto-select new_betslip if selections come from betslip
    } else {
      // Clear selections when switching to new_selection to ensure isolation
      if (betSource === "new_selection") {
        setSelectedSelections([]);
      }
    }
  }, [route.params?.selections]);

  const { data: matches = [] } = useQuery<Match[]>({
    queryKey: ["/api/matches"],
  });

  const { data: userBets = [] } = useQuery<Bet[]>({
    queryKey: ["/api/bets", user?.id],
    enabled: !!user?.id && betSource === "existing",
  });

  // Calculate total odds from selected bet or selections
  const totalOdds = useMemo(() => {
    if (betSource === "existing" && selectedBet) {
      return selectedBet.totalOdds;
    }
    if (betSource === "new_selection" && selectedSelections.length > 0) {
      return selectedSelections.reduce((acc, s) => acc * s.odds, 1);
    }
    if (betSource === "new_betslip" && selectedSelections.length > 0) {
      return selectedSelections.reduce((acc, s) => acc * s.odds, 1);
    }
    return 1;
  }, [betSource, selectedBet, selectedSelections]);

  // Fetch bet details when existing bet is selected
  const { data: betDetail } = useQuery({
    queryKey: ["/api/bets/detail", selectedBet?.id],
    queryFn: async () => {
      if (!selectedBet) return null;
      const response = await apiRequest("GET", `/api/bets/detail/${selectedBet.id}`);
      if (!response.ok) return null;
      return await response.json();
    },
    enabled: !!selectedBet && betSource === "existing",
  });

  const formatTime = (dateString: string | Date) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    
    if (hours < 0) return "Live";
    if (hours < 24) return `${hours}h`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const handleSelectBet = (bet: Bet) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBet(bet);
  };

  const handleCreateNewBetSlip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    navigation.navigate("BetSlip", {
      selections: selectedSelections.length > 0 ? selectedSelections : undefined,
      returnToPool: true,
    });
  };

  const createPoolMutation = useMutation({
    mutationFn: async () => {
      console.log("Create pool mutation started", { user: user?.id, title, targetAmount, betSource });
      
      if (!user) throw new Error("Not logged in");
      if (!title.trim()) throw new Error("Title is required");
      if (!targetAmount || parseFloat(targetAmount) <= 0) throw new Error("Invalid target amount");

      let betSlipData: any = { selections: [] };
      let calculatedOdds = 1;

      if (betSource === "existing" && selectedBet && betDetail) {
        // Use existing bet's legs
        betSlipData = {
          selections: betDetail.legs?.map((leg: any) => ({
            matchId: leg.matchId,
            selection: leg.selection,
            odds: leg.odds,
            teams: leg.match ? `${leg.match.homeTeam} vs ${leg.match.awayTeam}` : "",
          })) || [],
        };
        calculatedOdds = selectedBet.totalOdds;
      } else if (betSource === "new_selection" && selectedSelections.length > 0) {
        // Use new selections
        betSlipData = {
          selections: selectedSelections.map(s => ({
            matchId: s.match.id || (s.match as any)._id,
            selection: s.selection,
            odds: s.odds,
            teams: `${s.match.homeTeam} vs ${s.match.awayTeam}`,
          })),
        };
        calculatedOdds = totalOdds;
      } else if (betSource === "new_betslip" && selectedSelections.length > 0) {
        // Use betslip selections
        betSlipData = {
          selections: selectedSelections.map(s => ({
            matchId: s.match.id || (s.match as any)._id,
            selection: s.selection,
            odds: s.odds,
            teams: `${s.match.homeTeam} vs ${s.match.awayTeam}`,
          })),
        };
        calculatedOdds = totalOdds;
      } else {
        throw new Error("Please select a bet or create selections for the pool");
      }

      if (betSlipData.selections.length === 0) {
        throw new Error("No bet selections found. Please select a bet or create new selections.");
      }

      const deadline = new Date();
      deadline.setHours(deadline.getHours() + parseInt(hoursUntilDeadline));

      const poolData = {
        creatorId: user.id,
        title: title.trim(),
        description: description.trim() || null,
        targetAmount: parseFloat(targetAmount),
        minContribution: parseFloat(minContribution) || 10,
        maxContribution: null,
        deadline: deadline.toISOString(),
        status: "active",
        betSlipData,
        totalOdds: calculatedOdds,
        result: null,
      };
      
      console.log("Sending pool creation request", poolData);
      
      const response = await apiRequest("POST", "/api/pools", poolData);
      const data = await response.json();
      console.log("Pool creation response", data);
      
      return data;
    },
    onSuccess: (data) => {
      console.log("Pool created successfully", data);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/pools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
      
      // Use window.alert for web compatibility
      if (typeof window !== "undefined" && window.alert) {
        window.alert("Pool Created! Your community pool is now live");
        navigation.goBack();
      } else {
        Alert.alert("Pool Created!", "Your community pool is now live", [
          { text: "OK", onPress: () => navigation.goBack() },
        ]);
      }
    },
    onError: (error: Error) => {
      console.error("Create pool error:", error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message || "Failed to create pool");
    },
  });

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={styles.infoCard}>
          <Feather name="info" size={18} color={BrandColors.secondary} />
          <ThemedText style={[styles.infoText, { color: theme.textSecondary }]}>
            Create a betting pool and invite others to join. When the pool fills, the bet is placed automatically.
          </ThemedText>
        </View>

        <View style={styles.formGroup}>
          <ThemedText style={styles.label}>Pool Title</ThemedText>
          <TextInput
            style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g., Weekend Football Combo"
            placeholderTextColor={theme.textDisabled}
          />
        </View>

        <View style={styles.formGroup}>
          <ThemedText style={styles.label}>Description (Optional)</ThemedText>
          <TextInput
            style={[styles.textArea, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
            value={description}
            onChangeText={setDescription}
            placeholder="Describe your betting strategy..."
            placeholderTextColor={theme.textDisabled}
            multiline
            numberOfLines={3}
          />
        </View>

        {/* Bet Selection Section */}
        <View style={styles.formGroup}>
          <ThemedText style={styles.label}>Select Pool Bet</ThemedText>
          <View style={styles.betSourceOptions}>
            <Pressable
              style={[
                styles.betSourceOption,
                { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
                betSource === "existing" && { borderColor: BrandColors.secondary, borderWidth: 2 },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setBetSource("existing");
                setSelectedSelections([]);
              }}
            >
              <Feather name="clock" size={18} color={betSource === "existing" ? BrandColors.secondary : theme.textSecondary} />
              <ThemedText style={[styles.betSourceText, betSource === "existing" && { color: BrandColors.secondary }]}>
                Existing Bet
              </ThemedText>
            </Pressable>
            <Pressable
              style={[
                styles.betSourceOption,
                { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
                betSource === "new_betslip" && { borderColor: BrandColors.secondary, borderWidth: 2 },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setBetSource("new_betslip");
                setSelectedBet(null);
              }}
            >
              <Feather name="file-text" size={18} color={betSource === "new_betslip" ? BrandColors.secondary : theme.textSecondary} />
              <ThemedText style={[styles.betSourceText, betSource === "new_betslip" && { color: BrandColors.secondary }]}>
                New Bet Slip
              </ThemedText>
            </Pressable>
            <Pressable
              style={[
                styles.betSourceOption,
                { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
                betSource === "new_selection" && { borderColor: BrandColors.secondary, borderWidth: 2 },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setBetSource("new_selection");
                setSelectedBet(null);
                // Clear any selections from HomeScreen or other sources when switching to new_selection
                setSelectedSelections([]);
              }}
            >
              <Feather name="plus-circle" size={18} color={betSource === "new_selection" ? BrandColors.secondary : theme.textSecondary} />
              <ThemedText style={[styles.betSourceText, betSource === "new_selection" && { color: BrandColors.secondary }]}>
                New Selection
              </ThemedText>
            </Pressable>
          </View>

          {/* Existing Bet Selection */}
          {betSource === "existing" && (
            <View style={styles.betSelectionContainer}>
              {userBets.length === 0 ? (
                <Card style={[styles.emptyBetCard, { backgroundColor: theme.backgroundSecondary }]}>
                  <Feather name="inbox" size={32} color={theme.textSecondary} />
                  <ThemedText style={[styles.emptyBetText, { color: theme.textSecondary }]}>
                    No bets found. Place a bet first or choose "New Selection".
                  </ThemedText>
                </Card>
              ) : (
                <ScrollView style={styles.betsList} nestedScrollEnabled>
                  {userBets.map((bet) => (
                    <Pressable
                      key={bet.id}
                      style={[
                        styles.betOption,
                        { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
                        selectedBet?.id === bet.id && { borderColor: BrandColors.secondary, borderWidth: 2, backgroundColor: BrandColors.secondary + "20" },
                      ]}
                      onPress={() => handleSelectBet(bet)}
                    >
                      <View style={styles.betOptionContent}>
                        <ThemedText style={styles.betOptionOdds}>{bet.totalOdds.toFixed(2)}x</ThemedText>
                        <View style={styles.betOptionDetails}>
                          <ThemedText style={styles.betOptionStatus}>
                            {bet.status === "pending" ? "Pending" : bet.status}
                          </ThemedText>
                          <ThemedText style={[styles.betOptionStake, { color: theme.textSecondary }]}>
                            Stake: {formatCurrency(bet.stake)}
                          </ThemedText>
                        </View>
                        {selectedBet?.id === bet.id && (
                          <Feather name="check-circle" size={20} color={BrandColors.secondary} />
                        )}
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          {/* New Bet Slip Option */}
          {betSource === "new_betslip" && (
            <View style={styles.betSelectionContainer}>
              <Card style={[styles.betslipCard, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText style={styles.betslipCardTitle}>Create Bet Slip</ThemedText>
                <ThemedText style={[styles.betslipCardText, { color: theme.textSecondary }]}>
                  Build your bet slip with multiple selections
                </ThemedText>
                <Button
                  onPress={handleCreateNewBetSlip}
                  style={[styles.betslipButton, { backgroundColor: BrandColors.secondary }]}
                >
                  <ThemedText style={styles.betslipButtonText}>Go to Bet Slip</ThemedText>
                  <Feather name="arrow-right" size={18} color="#FFFFFF" />
                </Button>
                {selectedSelections.length > 0 && (
                  <View style={styles.selectionsPreview}>
                    <ThemedText style={[styles.selectionsPreviewTitle, { color: theme.textSecondary }]}>
                      {selectedSelections.length} selection{selectedSelections.length !== 1 ? "s" : ""} selected
                    </ThemedText>
                    <ThemedText style={styles.selectionsPreviewOdds}>
                      Total Odds: {totalOdds.toFixed(2)}x
                    </ThemedText>
                  </View>
                )}
              </Card>
            </View>
          )}

          {/* New Selection Option */}
          {betSource === "new_selection" && (
            <View style={styles.betSelectionContainer}>
              {/* Selected Selections Summary */}
              {selectedSelections.length > 0 && (
                <Card style={[styles.selectionsSummaryCard, { backgroundColor: theme.backgroundSecondary }]}>
                  <View style={styles.selectionsSummaryHeader}>
                    <ThemedText style={styles.selectionsSummaryTitle}>
                      {selectedSelections.length} Selection{selectedSelections.length !== 1 ? "s" : ""}
                    </ThemedText>
                    <ThemedText style={[styles.selectionsSummaryOdds, { color: BrandColors.primary }]}>
                      {totalOdds.toFixed(2)}x
                    </ThemedText>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectionsSummaryList}>
                    {selectedSelections.map((sel, idx) => (
                      <View key={idx} style={[styles.selectionChip, { backgroundColor: theme.background }]}>
                        <ThemedText style={styles.selectionChipText} numberOfLines={1}>
                          {sel.match.homeTeam.substring(0, 8)} vs {sel.match.awayTeam.substring(0, 8)}
                        </ThemedText>
                        <ThemedText style={[styles.selectionChipOdds, { color: BrandColors.primary }]}>
                          {sel.selection === "home" ? "1" : sel.selection === "away" ? "2" : "X"} @ {sel.odds.toFixed(2)}
                        </ThemedText>
                        <Pressable
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            setSelectedSelections(prev => prev.filter((_, i) => i !== idx));
                          }}
                          hitSlop={8}
                        >
                          <Feather name="x" size={14} color={theme.textSecondary} />
                        </Pressable>
                      </View>
                    ))}
                  </ScrollView>
                </Card>
              )}

              {/* Match List */}
              <Card style={[styles.matchListCard, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText style={styles.matchListTitle}>Select Matches</ThemedText>
                <ScrollView style={styles.matchListScroll} nestedScrollEnabled>
                  {matches.length === 0 ? (
                    <View style={styles.emptyMatchList}>
                      <Feather name="calendar" size={32} color={theme.textSecondary} />
                      <ThemedText style={[styles.emptyMatchListText, { color: theme.textSecondary }]}>
                        No matches available
                      </ThemedText>
                    </View>
                  ) : (
                    matches.map((match) => {
                      const isHomeSelected = selectedSelections.some(s => s.match.id === match.id && s.selection === "home");
                      const isDrawSelected = selectedSelections.some(s => s.match.id === match.id && s.selection === "draw");
                      const isAwaySelected = selectedSelections.some(s => s.match.id === match.id && s.selection === "away");

                      return (
                        <View key={match.id} style={[styles.inlineMatchCard, { backgroundColor: theme.background }]}>
                          <View style={styles.inlineMatchHeader}>
                            <View style={styles.inlineMatchLeagueRow}>
                              <ThemedText style={styles.sportIcon}>{getSportIcon(match.sport)}</ThemedText>
                              <ThemedText style={[styles.inlineMatchLeague, { color: theme.textSecondary }]}>
                                {match.league}
                              </ThemedText>
                            </View>
                            <ThemedText style={[styles.inlineMatchTime, { color: theme.textSecondary }]}>
                              {formatTime(match.startTime)}
                            </ThemedText>
                          </View>
                          <View style={styles.inlineMatchTeams}>
                            <ThemedText style={styles.inlineMatchTeam} numberOfLines={1}>
                              {match.homeTeam}
                            </ThemedText>
                            <ThemedText style={[styles.inlineMatchVs, { color: theme.textSecondary }]}>vs</ThemedText>
                            <ThemedText style={styles.inlineMatchTeam} numberOfLines={1}>
                              {match.awayTeam}
                            </ThemedText>
                          </View>
                          <View style={styles.inlineMatchOdds}>
                            <Pressable
                              style={[
                                styles.inlineOddsButton,
                                {
                                  backgroundColor: isHomeSelected ? BrandColors.secondary : BrandColors.primary,
                                },
                              ]}
                              onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                const existing = selectedSelections.find(s => s.match.id === match.id);
                                if (existing) {
                                  if (existing.selection === "home") {
                                    setSelectedSelections(prev => prev.filter(s => s.match.id !== match.id));
                                  } else {
                                    setSelectedSelections(prev =>
                                      prev.map(s => s.match.id === match.id ? { match, selection: "home", odds: match.homeOdds } : s)
                                    );
                                  }
                                } else {
                                  setSelectedSelections(prev => [...prev, { match, selection: "home", odds: match.homeOdds }]);
                                }
                              }}
                            >
                              <ThemedText style={styles.inlineOddsLabel}>1</ThemedText>
                              <ThemedText style={styles.inlineOddsValue}>{match.homeOdds.toFixed(2)}</ThemedText>
                            </Pressable>
                            {match.drawOdds && (
                              <Pressable
                                style={[
                                  styles.inlineOddsButton,
                                  {
                                    backgroundColor: isDrawSelected ? BrandColors.secondary : BrandColors.primary,
                                  },
                                ]}
                                onPress={() => {
                                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                  const existing = selectedSelections.find(s => s.match.id === match.id);
                                  if (existing) {
                                    if (existing.selection === "draw") {
                                      setSelectedSelections(prev => prev.filter(s => s.match.id !== match.id));
                                    } else {
                                      setSelectedSelections(prev =>
                                        prev.map(s => s.match.id === match.id ? { match, selection: "draw", odds: match.drawOdds! } : s)
                                      );
                                    }
                                  } else {
                                    setSelectedSelections(prev => [...prev, { match, selection: "draw", odds: match.drawOdds! }]);
                                  }
                                }}
                              >
                                <ThemedText style={styles.inlineOddsLabel}>X</ThemedText>
                                <ThemedText style={styles.inlineOddsValue}>{match.drawOdds.toFixed(2)}</ThemedText>
                              </Pressable>
                            )}
                            <Pressable
                              style={[
                                styles.inlineOddsButton,
                                {
                                  backgroundColor: isAwaySelected ? BrandColors.secondary : BrandColors.primary,
                                },
                              ]}
                              onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                const existing = selectedSelections.find(s => s.match.id === match.id);
                                if (existing) {
                                  if (existing.selection === "away") {
                                    setSelectedSelections(prev => prev.filter(s => s.match.id !== match.id));
                                  } else {
                                    setSelectedSelections(prev =>
                                      prev.map(s => s.match.id === match.id ? { match, selection: "away", odds: match.awayOdds } : s)
                                    );
                                  }
                                } else {
                                  setSelectedSelections(prev => [...prev, { match, selection: "away", odds: match.awayOdds }]);
                                }
                              }}
                            >
                              <ThemedText style={styles.inlineOddsLabel}>2</ThemedText>
                              <ThemedText style={styles.inlineOddsValue}>{match.awayOdds.toFixed(2)}</ThemedText>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </Card>
            </View>
          )}
        </View>

        <View style={styles.row}>
          <View style={[styles.formGroup, styles.halfWidth]}>
            <ThemedText style={styles.label}>Target Amount (₦)</ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
              value={targetAmount}
              onChangeText={setTargetAmount}
              placeholder="500"
              placeholderTextColor={theme.textDisabled}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={[styles.formGroup, styles.halfWidth]}>
            <ThemedText style={styles.label}>Min Contribution (₦)</ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
              value={minContribution}
              onChangeText={setMinContribution}
              placeholder="10"
              placeholderTextColor={theme.textDisabled}
              keyboardType="decimal-pad"
            />
          </View>
        </View>

        <View style={styles.formGroup}>
          <ThemedText style={styles.label}>Deadline (Hours from now)</ThemedText>
          <View style={styles.deadlineOptions}>
            {["12", "24", "48", "72"].map((hours) => (
              <Card
                key={hours}
                elevation={hoursUntilDeadline === hours ? 2 : 1}
                style={[
                  styles.deadlineOption,
                  hoursUntilDeadline === hours && { borderWidth: 2, borderColor: BrandColors.secondary },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setHoursUntilDeadline(hours);
                }}
              >
                <ThemedText style={[styles.deadlineText, hoursUntilDeadline === hours && { color: BrandColors.secondary }]}>
                  {hours}h
                </ThemedText>
              </Card>
            ))}
          </View>
        </View>

        <Card elevation={2} style={styles.previewCard}>
          <ThemedText style={styles.previewTitle}>Pool Preview</ThemedText>
          <View style={styles.previewRow}>
            <ThemedText style={[styles.previewLabel, { color: theme.textSecondary }]}>Title</ThemedText>
            <ThemedText style={styles.previewValue}>{title || "Untitled"}</ThemedText>
          </View>
          <View style={styles.previewRow}>
            <ThemedText style={[styles.previewLabel, { color: theme.textSecondary }]}>Target</ThemedText>
            <ThemedText style={styles.previewValue}>{formatCurrency(parseFloat(targetAmount) || 0, 0)}</ThemedText>
          </View>
          <View style={styles.previewRow}>
            <ThemedText style={[styles.previewLabel, { color: theme.textSecondary }]}>Min Entry</ThemedText>
            <ThemedText style={styles.previewValue}>{formatCurrency(parseFloat(minContribution) || 10, 0)}</ThemedText>
          </View>
          <View style={styles.previewRow}>
            <ThemedText style={[styles.previewLabel, { color: theme.textSecondary }]}>Closes In</ThemedText>
            <ThemedText style={styles.previewValue}>{hoursUntilDeadline} hours</ThemedText>
          </View>
        </Card>

        <Button
          onPress={() => {
            console.log("Create pool button pressed", { title, targetAmount, user: user?.id });
            createPoolMutation.mutate();
          }}
          disabled={createPoolMutation.isPending || !title || !targetAmount}
          style={[styles.createButton, { backgroundColor: BrandColors.secondary }]}
        >
          {createPoolMutation.isPending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            "Create Pool"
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
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    padding: Spacing.md,
    backgroundColor: "rgba(59, 130, 246, 0.1)",
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.xl,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
  },
  formGroup: {
    marginBottom: Spacing.lg,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: Spacing.sm,
  },
  input: {
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 16,
    borderWidth: 1,
  },
  textArea: {
    minHeight: 80,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    fontSize: 16,
    borderWidth: 1,
    textAlignVertical: "top",
  },
  row: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  halfWidth: {
    flex: 1,
  },
  deadlineOptions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  deadlineOption: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  deadlineText: {
    fontSize: 16,
    fontWeight: "600",
  },
  previewCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  previewTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  previewRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  previewLabel: {
    fontSize: 14,
  },
  previewValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  createButton: {
    marginTop: Spacing.sm,
  },
  betSourceOptions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  betSourceOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  betSourceText: {
    fontSize: 13,
    fontWeight: "600",
  },
  betSelectionContainer: {
    marginTop: Spacing.md,
  },
  betsList: {
    maxHeight: 200,
  },
  betOption: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  betOptionContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  betOptionOdds: {
    fontSize: 18,
    fontWeight: "700",
    color: BrandColors.primary,
    minWidth: 60,
  },
  betOptionDetails: {
    flex: 1,
    gap: 2,
  },
  betOptionStatus: {
    fontSize: 14,
    fontWeight: "600",
  },
  betOptionStake: {
    fontSize: 12,
  },
  emptyBetCard: {
    padding: Spacing.xl,
    alignItems: "center",
    gap: Spacing.md,
  },
  emptyBetText: {
    fontSize: 14,
    textAlign: "center",
  },
  betslipCard: {
    padding: Spacing.lg,
  },
  betslipCardTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  betslipCardText: {
    fontSize: 13,
    marginBottom: Spacing.md,
  },
  betslipButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  betslipButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  goToHomeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
  },
  goToHomeButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  selectionsPreview: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  selectionsPreviewTitle: {
    fontSize: 12,
    marginBottom: Spacing.xs,
  },
  selectionsPreviewOdds: {
    fontSize: 14,
    fontWeight: "600",
    color: BrandColors.primary,
  },
  selectionCard: {
    padding: Spacing.lg,
  },
  selectionCardTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  selectionCardText: {
    fontSize: 13,
    marginBottom: Spacing.md,
  },
  selectionsList: {
    gap: Spacing.sm,
  },
  selectionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  selectionItemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
  selectionItemOdds: {
    fontSize: 13,
    fontWeight: "600",
  },
  totalOddsText: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  emptySelectionText: {
    fontSize: 13,
    textAlign: "center",
    fontStyle: "italic",
  },
  selectionsSummaryCard: {
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  selectionsSummaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  selectionsSummaryTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  selectionsSummaryOdds: {
    fontSize: 16,
    fontWeight: "700",
  },
  selectionsSummaryList: {
    maxHeight: 80,
  },
  selectionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    marginRight: Spacing.xs,
    maxWidth: 200,
  },
  selectionChipText: {
    fontSize: 11,
    fontWeight: "500",
    flex: 1,
  },
  selectionChipOdds: {
    fontSize: 11,
    fontWeight: "600",
  },
  matchListCard: {
    padding: Spacing.md,
    maxHeight: 400,
  },
  matchListTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  matchListScroll: {
    maxHeight: 350,
  },
  emptyMatchList: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyMatchListText: {
    fontSize: 13,
  },
  inlineMatchCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.sm,
  },
  inlineMatchHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  inlineMatchLeagueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  sportIcon: {
    fontSize: 14,
  },
  inlineMatchLeague: {
    fontSize: 11,
    fontWeight: "500",
  },
  inlineMatchTime: {
    fontSize: 11,
  },
  inlineMatchTeams: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  inlineMatchTeam: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
    textAlign: "center",
  },
  inlineMatchVs: {
    fontSize: 11,
    marginHorizontal: Spacing.xs,
  },
  inlineMatchOdds: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  inlineOddsButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  inlineOddsLabel: {
    fontSize: 10,
    fontWeight: "500",
    color: "#FFFFFF",
    opacity: 0.8,
    marginBottom: 2,
  },
  inlineOddsValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
