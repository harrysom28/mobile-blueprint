import React, { useState, useEffect, useMemo } from "react";
import { View, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors, Shadows } from "@/constants/theme";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Match } from "@shared/schema";

type MatchDetailRouteProp = RouteProp<RootStackParamList, "MatchDetail">;

interface Market {
  id: string;
  name: string;
  type: string;
  selections: { label: string; value: string; odds: number }[];
  isPaired?: boolean; // For Over/Under markets that show pairs
}

export default function MatchDetailModal() {
  const { theme } = useTheme();
  const route = useRoute<MatchDetailRouteProp>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { match, initialTab } = route.params;
  const [activeTab, setActiveTab] = useState<"Markets" | "Stats">(initialTab || "Markets");
  const [selectedSelection, setSelectedSelection] = useState<{ marketId: string; label: string; value: string; odds: number } | null>(null);

  // Use markets from external API if available, otherwise generate default markets
  const markets: Market[] = useMemo(() => {
    // If match has markets from external API, use those
    if (match.markets && match.markets.length > 0) {
      return match.markets.map((market, index) => ({
        id: `${market.type}_${index}`,
        name: market.name,
        type: market.type,
        isPaired: market.type === "totals" || market.type === "spreads", // Pair over/under and spreads
        selections: market.selections.map((sel) => ({
          label: sel.name,
          value: sel.value,
          odds: sel.odds,
        })),
      }));
    }
    
    // Fallback: Generate default markets based on match data
    return [
      {
        id: "1x2_fulltime",
        name: "1X2 (Full Time Result)",
        type: "1X2",
        selections: [
          { label: "Home", value: "home", odds: match.homeOdds },
          { label: "Draw", value: "draw", odds: match.drawOdds || 3.40 },
          { label: "Away", value: "away", odds: match.awayOdds },
        ],
      },
      {
        id: "1x2_firsthalf",
        name: "1X2 - 1UP (First Half Result)",
        type: "1X2",
        selections: [
          { label: "Home", value: "home_1h", odds: match.homeOdds * 0.58 },
          { label: "Draw", value: "draw_1h", odds: match.drawOdds || 3.40 },
          { label: "Away", value: "away_1h", odds: match.awayOdds * 0.81 },
        ],
      },
      {
        id: "1x2_secondhalf",
        name: "1X2 - 2UP (Second Half Result)",
        type: "1X2",
        selections: [
          { label: "Home", value: "home_2h", odds: match.homeOdds * 0.92 },
          { label: "Draw", value: "draw_2h", odds: match.drawOdds || 3.40 },
          { label: "Away", value: "away_2h", odds: match.awayOdds * 0.97 },
        ],
      },
      {
        id: "over_under",
        name: "Over/Under (Total Goals)",
        type: "total",
        isPaired: true,
        selections: [
          { label: "Over 0.5", value: "over_0.5", odds: 1.07 },
          { label: "Under 0.5", value: "under_0.5", odds: 7.20 },
          { label: "Over 1.5", value: "over_1.5", odds: 1.39 },
          { label: "Under 1.5", value: "under_1.5", odds: 2.85 },
          { label: "Over 2.5", value: "over_2.5", odds: 2.20 },
          { label: "Under 2.5", value: "under_2.5", odds: 1.63 },
          { label: "Over 3.5", value: "over_3.5", odds: 3.90 },
          { label: "Under 3.5", value: "under_3.5", odds: 1.22 },
          { label: "Over 4.5", value: "over_4.5", odds: 7.50 },
          { label: "Under 4.5", value: "under_4.5", odds: 1.07 },
        ],
      },
      {
        id: "over_under_early",
        name: "Over/Under - Early Goals",
        type: "total",
        isPaired: true,
        selections: [
          { label: "Over 1.5", value: "over_early_1.5", odds: 1.35 },
          { label: "Under 1.5", value: "under_early_1.5", odds: 2.85 },
        ],
      },
    ];
  }, [match.markets, match.homeOdds, match.awayOdds, match.drawOdds]);

  // All markets expanded by default
  const [expandedMarkets, setExpandedMarkets] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Initialize all markets as expanded
    setExpandedMarkets(new Set(markets.map(m => m.id)));
  }, []);

  const formatTime = (dateString: string | Date) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    
    if (hours < 0) return "Live";
    if (hours < 24) return `${hours}h`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const toggleMarket = (marketId: string) => {
    Haptics.selectionAsync();
    setExpandedMarkets(prev => {
      const next = new Set(prev);
      if (next.has(marketId)) {
        next.delete(marketId);
      } else {
        next.add(marketId);
      }
      return next;
    });
  };

  const handleSelectSelection = (marketId: string, label: string, value: string, odds: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedSelection({ marketId, label, value, odds });
  };

  // Group Over/Under selections into pairs
  const getPairedSelections = (selections: { label: string; value: string; odds: number }[]) => {
    const pairs: Array<{ over: { label: string; value: string; odds: number }; under: { label: string; value: string; odds: number } }> = [];
    for (let i = 0; i < selections.length; i += 2) {
      if (i + 1 < selections.length) {
        pairs.push({
          over: selections[i],
          under: selections[i + 1],
        });
      }
    }
    return pairs;
  };

  const handleAddToBetSlip = () => {
    if (!selectedSelection) return;
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    navigation.navigate("BetSlip", {
      selections: [{
        match,
        selection: selectedSelection.value,
        odds: selectedSelection.odds,
      }],
    });
  };

  // Generate team form data (last 5 matches)
  const getTeamForm = (teamName: string) => {
    // Mock data - in real app, this would come from API
    const homeForm = ['W', 'W', 'D', 'W', 'L'];
    const awayForm = ['L', 'W', 'D', 'L', 'W'];
    return teamName === match.homeTeam ? homeForm : awayForm;
  };

  const getWinRate = (form: string[]) => {
    const wins = form.filter(r => r === 'W').length;
    return Math.round((wins / form.length) * 100);
  };

  const getResultColor = (result: string) => {
    if (result === 'W') return BrandColors.primary;
    if (result === 'D') return theme.textSecondary;
    return BrandColors.error;
  };

  const renderDonutChart = (winRate: number, color: string) => {
    // Calculate angles for the donut chart
    const winAngle = (winRate / 100) * 360;
    const lossAngle = 360 - winAngle;
    
    return (
      <View style={styles.donutChartContainer}>
        <View style={styles.donutChartOuter}>
          {/* Full background circle (losses in light grey) */}
          <View style={[styles.donutChartFull, { 
            borderColor: theme.border,
            borderWidth: 12,
          }]} />
          
          {/* Win segment - right half */}
          {winRate > 0 && (
            <View style={[styles.donutChartSegment, {
              borderColor: color,
              borderWidth: 12,
              borderRightColor: winRate >= 12.5 ? color : 'transparent',
              borderBottomColor: winRate >= 25 ? color : 'transparent',
              borderLeftColor: 'transparent',
              borderTopColor: 'transparent',
              transform: [{ rotate: '-90deg' }],
            }]} />
          )}
          
          {/* Win segment - bottom right quarter */}
          {winRate > 25 && (
            <View style={[styles.donutChartSegment, {
              borderColor: color,
              borderWidth: 12,
              borderTopColor: 'transparent',
              borderRightColor: winRate >= 37.5 ? color : 'transparent',
              borderBottomColor: winRate >= 50 ? color : 'transparent',
              borderLeftColor: 'transparent',
              transform: [{ rotate: '0deg' }],
            }]} />
          )}
          
          {/* Win segment - bottom left quarter */}
          {winRate > 50 && (
            <View style={[styles.donutChartSegment, {
              borderColor: color,
              borderWidth: 12,
              borderTopColor: 'transparent',
              borderLeftColor: 'transparent',
              borderRightColor: winRate >= 62.5 ? color : 'transparent',
              borderBottomColor: winRate >= 75 ? color : 'transparent',
              transform: [{ rotate: '90deg' }],
            }]} />
          )}
          
          {/* Win segment - top left quarter */}
          {winRate > 75 && (
            <View style={[styles.donutChartSegment, {
              borderColor: color,
              borderWidth: 12,
              borderTopColor: winRate >= 87.5 ? color : 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: winRate >= 100 ? color : 'transparent',
              transform: [{ rotate: '180deg' }],
            }]} />
          )}
          
          {/* Inner white circle (hollow center) */}
          <View style={styles.donutChartInner}>
            <ThemedText style={[styles.donutChartPercentage, { color }]}>{winRate}%</ThemedText>
            <ThemedText style={[styles.donutChartLabel, { color: theme.textSecondary }]}>Win Rate</ThemedText>
          </View>
        </View>
      </View>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Match Header */}
        <Card style={styles.matchHeaderCard} elevation={1}>
          <View style={styles.matchHeader}>
            <View style={styles.leagueContainer}>
              <ThemedText style={[styles.league, { color: theme.textSecondary }]}>
                {match.league}
              </ThemedText>
              {match.isLive ? (
                <View style={[styles.liveBadge, { backgroundColor: BrandColors.error }]}>
                  <ThemedText style={styles.liveText}>LIVE</ThemedText>
                </View>
              ) : null}
            </View>
            <ThemedText style={[styles.time, { color: theme.textSecondary }]}>
              {formatTime(match.startTime)}
            </ThemedText>
          </View>

          <View style={styles.teamsContainer}>
            <ThemedText style={[styles.teamName, { flex: 1, textAlign: 'right' }]}>{match.homeTeam}</ThemedText>
            <ThemedText style={[styles.vs, { color: theme.textSecondary }]}>vs</ThemedText>
            <ThemedText style={[styles.teamName, { flex: 1, textAlign: 'left' }]}>{match.awayTeam}</ThemedText>
          </View>
        </Card>

        {/* Tabs */}
        <View style={styles.tabsContainer}>
          <Pressable
            style={[
              styles.tab,
              activeTab === "Markets" && styles.activeTab,
              { borderBottomColor: activeTab === "Markets" ? BrandColors.primary : "transparent" },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("Markets");
            }}
          >
            <ThemedText style={[styles.tabText, activeTab === "Markets" && { color: BrandColors.primary, fontWeight: "600" }]}>
              Markets
            </ThemedText>
          </Pressable>
          <Pressable
            style={[
              styles.tab,
              activeTab === "Stats" && styles.activeTab,
              { borderBottomColor: activeTab === "Stats" ? BrandColors.primary : "transparent" },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("Stats");
            }}
          >
            <ThemedText style={[styles.tabText, activeTab === "Stats" && { color: BrandColors.primary, fontWeight: "600" }]}>
              Stats
            </ThemedText>
          </Pressable>
        </View>

        {/* Content based on active tab */}
        {activeTab === "Markets" ? (
          <View style={styles.marketsContainer}>
          {markets.map((market) => {
            const isExpanded = expandedMarkets.has(market.id);
            const isPaired = market.isPaired;
            
            return (
              <View key={market.id} style={styles.marketSection}>
                <Pressable
                  style={styles.marketHeader}
                  onPress={() => toggleMarket(market.id)}
                >
                  <View style={styles.marketHeaderLeft}>
                    <ThemedText style={styles.marketName}>{market.name}</ThemedText>
                  </View>
                  <View style={styles.marketHeaderRight}>
                    <Feather name="info" size={16} color={theme.textSecondary} style={styles.infoIcon} />
                    <Feather
                      name={isExpanded ? "chevron-up" : "chevron-down"}
                      size={20}
                      color={theme.text}
                    />
                  </View>
                </Pressable>

                {isExpanded && (
                  <View style={styles.selectionsContainer}>
                    {isPaired ? (
                      // Render paired selections (Over/Under) side by side
                      getPairedSelections(market.selections).map((pair, index) => (
                        <View key={index} style={styles.pairRow}>
                          <Pressable
                            style={[
                              styles.selectionButton,
                              styles.pairedButton,
                              { 
                                backgroundColor: selectedSelection?.marketId === market.id && 
                                selectedSelection?.value === pair.over.value 
                                  ? BrandColors.secondary 
                                  : BrandColors.primary 
                              },
                            ]}
                            onPress={() => handleSelectSelection(market.id, pair.over.label, pair.over.value, pair.over.odds)}
                          >
                            <ThemedText style={[styles.selectionLabel, styles.selectedText]}>
                              {pair.over.label}
                            </ThemedText>
                            <ThemedText style={[styles.selectionOdds, styles.selectedText]}>
                              {pair.over.odds.toFixed(2)}
                            </ThemedText>
                          </Pressable>
                          <View style={styles.pairSeparator} />
                          <Pressable
                            style={[
                              styles.selectionButton,
                              styles.pairedButton,
                              { 
                                backgroundColor: selectedSelection?.marketId === market.id && 
                                selectedSelection?.value === pair.under.value 
                                  ? BrandColors.secondary 
                                  : BrandColors.primary 
                              },
                            ]}
                            onPress={() => handleSelectSelection(market.id, pair.under.label, pair.under.value, pair.under.odds)}
                          >
                            <ThemedText style={[styles.selectionLabel, styles.selectedText]}>
                              {pair.under.label}
                            </ThemedText>
                            <ThemedText style={[styles.selectionOdds, styles.selectedText]}>
                              {pair.under.odds.toFixed(2)}
                            </ThemedText>
                          </Pressable>
                        </View>
                      ))
                    ) : (
                      // Render regular selections (1X2) side by side
                      <View style={styles.selectionsRow}>
                        {market.selections.map((selection) => {
                          const isSelected = selectedSelection?.marketId === market.id && 
                                            selectedSelection?.value === selection.value;
                          return (
                            <Pressable
                              key={selection.value}
                              style={[
                                styles.selectionButton,
                                { 
                                  backgroundColor: isSelected ? BrandColors.secondary : BrandColors.primary, 
                                  flex: 1 
                                },
                              ]}
                              onPress={() => handleSelectSelection(market.id, selection.label, selection.value, selection.odds)}
                            >
                              <ThemedText style={[styles.selectionLabel, styles.selectedText]}>
                                {selection.label}
                              </ThemedText>
                              <ThemedText style={[styles.selectionOdds, styles.selectedText]}>
                                {selection.odds.toFixed(2)}
                              </ThemedText>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })}
          </View>
        ) : (
          <View style={styles.statsContainer}>
            {/* Head to Head Section */}
            <Card style={[styles.statsCard, { backgroundColor: theme.backgroundSecondary }]} elevation={1}>
              <View style={styles.statsHeader}>
                <ThemedText style={[styles.statsTitle, { color: theme.text }]}>HEAD TO HEAD</ThemedText>
                <View style={styles.paginationContainer}>
                  <Pressable>
                    <Feather name="chevron-left" size={16} color={theme.textSecondary} />
                  </Pressable>
                  <ThemedText style={[styles.paginationText, { color: theme.textSecondary }]}>1/2</ThemedText>
                  <Pressable>
                    <Feather name="chevron-right" size={16} color={theme.textSecondary} />
                  </Pressable>
                </View>
              </View>

              {/* Win Probability */}
              <View style={styles.statSection}>
                <ThemedText style={[styles.statSectionTitle, { color: theme.textSecondary }]}>WIN PROBABILITY</ThemedText>
                <View style={styles.probabilityContainer}>
                  <View style={styles.probabilityRow}>
                    <ThemedText style={[styles.probabilityLabel, { color: theme.text }]}>{match.homeTeam.substring(0, 3).toUpperCase()}</ThemedText>
                    <View style={styles.probabilityBarWrapper}>
                      <View style={[styles.probabilityBar, { backgroundColor: BrandColors.primary, width: "82%" }]} />
                      <ThemedText style={[styles.probabilityValue, { color: BrandColors.primary }]}>82%</ThemedText>
                    </View>
                  </View>
                  <View style={styles.probabilityRow}>
                    <ThemedText style={[styles.probabilityLabel, { color: theme.text }]}>DRAW</ThemedText>
                    <View style={styles.probabilityBarWrapper}>
                      <View style={[styles.probabilityBar, { backgroundColor: theme.textSecondary, width: "13%" }]} />
                      <ThemedText style={[styles.probabilityValue, { color: theme.textSecondary }]}>13%</ThemedText>
                    </View>
                  </View>
                  <View style={styles.probabilityRow}>
                    <ThemedText style={[styles.probabilityLabel, { color: theme.text }]}>{match.awayTeam.substring(0, 3).toUpperCase()}</ThemedText>
                    <View style={styles.probabilityBarWrapper}>
                      <View style={[styles.probabilityBar, { backgroundColor: BrandColors.error, width: "5%" }]} />
                      <ThemedText style={[styles.probabilityValue, { color: BrandColors.error }]}>5%</ThemedText>
                    </View>
                  </View>
                </View>
              </View>

              {/* Previous Meetings */}
              <View style={styles.statSection}>
                <ThemedText style={[styles.statSectionTitle, { color: theme.textSecondary }]}>PREVIOUS MEETINGS</ThemedText>
                <View style={styles.meetingsContainer}>
                  <View style={styles.meetingRow}>
                    <View style={styles.meetingLabelContainer}>
                      <ThemedText style={[styles.meetingLabel, { color: theme.text }]}>WINS</ThemedText>
                      <ThemedText style={[styles.meetingTeamLabel, { color: theme.textSecondary }]}>{match.homeTeam.substring(0, 3).toUpperCase()}</ThemedText>
                    </View>
                    <View style={styles.meetingBarWrapper}>
                      <View style={[styles.meetingBar, { backgroundColor: BrandColors.primary, width: "75%" }]} />
                      <ThemedText style={[styles.meetingValue, { color: BrandColors.primary }]}>3</ThemedText>
                    </View>
                  </View>
                  <View style={styles.meetingRow}>
                    <View style={styles.meetingLabelContainer}>
                      <ThemedText style={[styles.meetingLabel, { color: theme.text }]}>DRAWS</ThemedText>
                    </View>
                    <View style={styles.meetingBarWrapper}>
                      <View style={[styles.meetingBar, { backgroundColor: theme.textSecondary, width: "25%" }]} />
                      <ThemedText style={[styles.meetingValue, { color: theme.textSecondary }]}>1</ThemedText>
                    </View>
                  </View>
                  <View style={styles.meetingRow}>
                    <View style={styles.meetingLabelContainer}>
                      <ThemedText style={[styles.meetingLabel, { color: theme.text }]}>WINS</ThemedText>
                      <ThemedText style={[styles.meetingTeamLabel, { color: theme.textSecondary }]}>{match.awayTeam.substring(0, 3).toUpperCase()}</ThemedText>
                    </View>
                    <View style={styles.meetingBarWrapper}>
                      <View style={[styles.meetingBar, { backgroundColor: BrandColors.error, width: "0%" }]} />
                      <ThemedText style={[styles.meetingValue, { color: BrandColors.error }]}>0</ThemedText>
                    </View>
                  </View>
                </View>
              </View>
            </Card>

            {/* Team Form Section */}
            <Card style={styles.teamFormCard} elevation={2}>
              <ThemedText style={[styles.teamFormTitle, { color: theme.text }]}>Team Form</ThemedText>
              
              <View style={styles.teamsFormContainer}>
                {/* Home Team */}
                <View style={styles.teamFormColumn}>
                  <ThemedText style={[styles.teamFormName, { color: theme.text }]}>{match.homeTeam}</ThemedText>
                  
                  {/* Donut Chart */}
                  {(() => {
                    const homeForm = getTeamForm(match.homeTeam);
                    const homeWinRate = getWinRate(homeForm);
                    return renderDonutChart(homeWinRate, BrandColors.primary);
                  })()}
                  
                  {/* Last 5 Matches */}
                  <View style={styles.matchesList}>
                    {getTeamForm(match.homeTeam).map((result, index) => (
                      <View 
                        key={index} 
                        style={[
                          styles.matchResultBadge,
                          { backgroundColor: getResultColor(result) }
                        ]}
                      >
                        <ThemedText style={styles.matchResultText}>{result}</ThemedText>
                      </View>
                    ))}
                  </View>
                </View>

                {/* Divider */}
                <View style={[styles.teamFormDivider, { backgroundColor: theme.border }]} />

                {/* Away Team */}
                <View style={styles.teamFormColumn}>
                  <ThemedText style={[styles.teamFormName, { color: theme.text }]}>{match.awayTeam}</ThemedText>
                  
                  {/* Donut Chart */}
                  {(() => {
                    const awayForm = getTeamForm(match.awayTeam);
                    const awayWinRate = getWinRate(awayForm);
                    return renderDonutChart(awayWinRate, BrandColors.error);
                  })()}
                  
                  {/* Last 5 Matches */}
                  <View style={styles.matchesList}>
                    {getTeamForm(match.awayTeam).map((result, index) => (
                      <View 
                        key={index} 
                        style={[
                          styles.matchResultBadge,
                          { backgroundColor: getResultColor(result) }
                        ]}
                      >
                        <ThemedText style={styles.matchResultText}>{result}</ThemedText>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </Card>

            {/* Match Timeline */}
            <Card style={[styles.statsCard, { backgroundColor: theme.backgroundSecondary }]} elevation={1}>
              <View style={styles.timelineHeader}>
                <ThemedText style={[styles.statSectionTitle, { color: theme.textSecondary }]}>
                  MATCH TIMELINE
                </ThemedText>
              </View>
              <View style={styles.timelineContainer}>
                <View style={styles.timelineMinutesRow}>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>0'</ThemedText>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>15'</ThemedText>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>30'</ThemedText>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>45'</ThemedText>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>60'</ThemedText>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>75'</ThemedText>
                  <ThemedText style={[styles.timelineMinute, { color: theme.textSecondary }]}>90'</ThemedText>
                </View>
                <View style={styles.timelineBarContainer}>
                  <View style={[styles.timelineBar, { backgroundColor: theme.border }]} />
                </View>
                <View style={styles.timelineTeamsRow}>
                  <ThemedText style={[styles.timelineTeamAbbr, { color: theme.textSecondary }]}>
                    {match.homeTeam.substring(0, 3).toUpperCase()}
                  </ThemedText>
                  <ThemedText style={[styles.timelineTeamAbbr, { color: theme.textSecondary }]}>
                    {match.awayTeam.substring(0, 3).toUpperCase()}
                  </ThemedText>
                </View>
                <View style={styles.timelineFooter}>
                  <ThemedText style={[styles.timelineNote, { color: theme.textSecondary }]}>2x45 min</ThemedText>
                </View>
              </View>
            </Card>
          </View>
        )}
      </ScrollView>

      {/* Add to Bet Slip Button */}
      {selectedSelection && (
        <View style={[styles.footer, Shadows.fab, { backgroundColor: theme.background }]}>
          <View style={styles.footerInfo}>
            <ThemedText style={[styles.footerLabel, { color: theme.textSecondary }]}>
              Selected: {selectedSelection.label}
            </ThemedText>
            <ThemedText style={[styles.footerOdds, { color: BrandColors.primary }]}>
              {selectedSelection.odds.toFixed(2)}x
            </ThemedText>
          </View>
          <Pressable
            style={[styles.addButton, { backgroundColor: BrandColors.primary }]}
            onPress={handleAddToBetSlip}
          >
            <ThemedText style={styles.addButtonText}>Add to Bet Slip</ThemedText>
          </Pressable>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl * 3,
  },
  matchHeaderCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  matchHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  leagueContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  league: {
    fontSize: 12,
    fontWeight: "500",
  },
  liveBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  liveText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  time: {
    fontSize: 12,
  },
  teamsContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  teamName: {
    fontSize: 18,
    fontWeight: "700",
  },
  vs: {
    fontSize: 14,
    marginHorizontal: Spacing.lg,
    alignSelf: "center",
  },
  tabsContainer: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
    marginBottom: Spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: "center",
    borderBottomWidth: 2,
  },
  activeTab: {
    borderBottomWidth: 2,
  },
  tabText: {
    fontSize: 16,
    color: "#666",
  },
  marketsContainer: {
    gap: Spacing.sm,
  },
  marketSection: {
    marginBottom: Spacing.xs,
  },
  marketHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  marketHeaderLeft: {
    flex: 1,
  },
  marketHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  marketName: {
    fontSize: 15,
    fontWeight: "500",
  },
  infoIcon: {
    marginRight: Spacing.xs,
  },
  selectionsContainer: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
  },
  selectionsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  pairRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  pairSeparator: {
    width: 1,
    height: 60,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  selectionButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    minHeight: 50,
  },
  pairedButton: {
    flex: 1,
    minHeight: 60,
    paddingVertical: Spacing.lg,
  },
  selectedButton: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  selectionLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#FFFFFF",
  },
  selectionOdds: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  selectedText: {
    color: "#FFFFFF",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  footerInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  footerLabel: {
    fontSize: 14,
  },
  footerOdds: {
    fontSize: 18,
    fontWeight: "700",
  },
  addButton: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  statsContainer: {
    gap: Spacing.md,
  },
  statsCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
  },
  statsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
  },
  statsTitle: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  paginationContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  paginationText: {
    fontSize: 12,
    fontWeight: "500",
    minWidth: 30,
    textAlign: "center",
  },
  statSection: {
    marginBottom: Spacing.xl,
  },
  statSectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    marginBottom: Spacing.lg,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  probabilityContainer: {
    gap: Spacing.md,
  },
  probabilityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  probabilityLabel: {
    fontSize: 13,
    fontWeight: "600",
    width: 50,
    letterSpacing: 0.5,
  },
  probabilityBarWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    height: 28,
  },
  probabilityBar: {
    height: 28,
    borderRadius: BorderRadius.sm,
    minWidth: 20,
  },
  probabilityValue: {
    fontSize: 14,
    fontWeight: "700",
    minWidth: 45,
    textAlign: "right",
  },
  meetingsContainer: {
    gap: Spacing.md,
  },
  meetingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  meetingLabelContainer: {
    width: 80,
  },
  meetingLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
  meetingTeamLabel: {
    fontSize: 11,
    fontWeight: "500",
    letterSpacing: 0.5,
  },
  meetingBarWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    height: 28,
  },
  meetingBar: {
    height: 28,
    borderRadius: BorderRadius.sm,
    minWidth: 20,
  },
  meetingValue: {
    fontSize: 14,
    fontWeight: "700",
    minWidth: 30,
    textAlign: "right",
  },
  teamFormCard: {
    padding: Spacing.xl,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
  },
  teamFormTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: Spacing.xl,
    letterSpacing: 0.5,
  },
  teamsFormContainer: {
    flexDirection: "row",
    gap: Spacing.lg,
  },
  teamFormColumn: {
    flex: 1,
    alignItems: "center",
  },
  teamFormName: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  teamFormDivider: {
    width: 1,
    backgroundColor: "rgba(0,0,0,0.1)",
  },
  donutChartContainer: {
    marginBottom: Spacing.lg,
    alignItems: "center",
  },
  donutChartOuter: {
    width: 100,
    height: 100,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  donutChartFull: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  donutChartSegment: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  donutChartInner: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  donutChartPercentage: {
    fontSize: 18,
    fontWeight: "700",
  },
  donutChartLabel: {
    fontSize: 9,
    fontWeight: "500",
    marginTop: 2,
  },
  matchesList: {
    flexDirection: "row",
    gap: Spacing.xs,
    justifyContent: "center",
  },
  matchResultBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  matchResultText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  timelineHeader: {
    marginBottom: Spacing.lg,
  },
  timelineContainer: {
    gap: Spacing.sm,
  },
  timelineMinutesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xs,
  },
  timelineMinute: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  timelineBarContainer: {
    marginVertical: Spacing.sm,
  },
  timelineBar: {
    height: 3,
    borderRadius: 1.5,
    width: "100%",
  },
  timelineTeamsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xs,
    marginTop: Spacing.xs,
  },
  timelineTeamAbbr: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  timelineFooter: {
    alignItems: "flex-end",
    marginTop: Spacing.sm,
  },
  timelineNote: {
    fontSize: 10,
    fontWeight: "500",
    letterSpacing: 0.5,
  },
});

