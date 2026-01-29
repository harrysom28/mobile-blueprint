import React, { useState, useMemo } from "react";
import { View, StyleSheet, ScrollView, Pressable, FlatList, SectionList, RefreshControl, ActivityIndicator, TouchableWithoutFeedback } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors, Shadows } from "@/constants/theme";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Match } from "@shared/schema";
import AZFilterSidebar from "@/screens/AZFilterModal";

const SPORTS = ["All", "Football", "Basketball", "Tennis", "Cricket"];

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

interface HomeScreenProps {
  openAZFilterRef?: React.MutableRefObject<(() => void) | null>;
}

type HomeRouteProp = RouteProp<RootStackParamList, "Main">;

export default function HomeScreen({ openAZFilterRef }: HomeScreenProps) {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<HomeRouteProp>();
  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedMatches, setSelectedMatches] = useState<{ match: Match; selection: string; odds: number }[]>([]);
  const [azFilterVisible, setAzFilterVisible] = useState(false);
  
  // A-Z Filter states
  const [selectedDateFilter, setSelectedDateFilter] = useState<string | null>(null);
  const [selectedOddsRange, setSelectedOddsRange] = useState<string | null>(null);
  const [selectedLeague, setSelectedLeague] = useState<string | null>(null);

  // Expose function to toggle/close sidebar via ref
  React.useEffect(() => {
    if (openAZFilterRef) {
      openAZFilterRef.current = () => {
        // If modal is open, close it; otherwise open it
        setAzFilterVisible(prev => !prev);
      };
    }
    return () => {
      if (openAZFilterRef) {
        openAZFilterRef.current = null;
      }
    };
  }, [openAZFilterRef, azFilterVisible]);

  const { data: matches = [], isLoading, refetch, isRefetching } = useQuery<Match[]>({
    queryKey: ["/api/matches"],
  });

  // Apply all filters to matches
  const filteredMatches = useMemo(() => {
    let filtered = [...matches];

    // Sport filter
    if (selectedSport !== "All") {
      filtered = filtered.filter(m => m.sport === selectedSport);
    }

    // Date filter
    if (selectedDateFilter) {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      filtered = filtered.filter(m => {
        const matchDate = new Date(m.startTime);
        switch (selectedDateFilter) {
          case "today":
            return matchDate >= today && matchDate < tomorrow;
          case "tomorrow":
            const dayAfter = new Date(tomorrow);
            dayAfter.setDate(dayAfter.getDate() + 1);
            return matchDate >= tomorrow && matchDate < dayAfter;
          case "next3days":
            const next3Days = new Date(today);
            next3Days.setDate(next3Days.getDate() + 3);
            return matchDate >= today && matchDate < next3Days;
          case "next7days":
            const nextWeek = new Date(today);
            nextWeek.setDate(nextWeek.getDate() + 7);
            return matchDate >= today && matchDate < nextWeek;
          case "weekend":
          case "thisweekend":
            const dayOfWeek = now.getDay();
            const daysUntilSaturday = (6 - dayOfWeek + 7) % 7;
            const saturday = new Date(today);
            saturday.setDate(today.getDate() + (daysUntilSaturday === 0 && dayOfWeek !== 6 ? 7 : daysUntilSaturday));
            const monday = new Date(saturday);
            monday.setDate(saturday.getDate() + 2);
            return matchDate >= saturday && matchDate < monday;
          default:
            return true;
        }
      });
    }

    // Odds range filter - check if any odds in the match fall within the range
    if (selectedOddsRange && selectedOddsRange !== "All") {
      filtered = filtered.filter(m => {
        const allOdds = [m.homeOdds, m.awayOdds, m.drawOdds].filter((o): o is number => o !== null && o !== undefined);
        
        return allOdds.some(odds => {
          switch (selectedOddsRange) {
            case "1.0-1.5":
              return odds >= 1.0 && odds <= 1.5;
            case "1.5-2.0":
              return odds >= 1.5 && odds <= 2.0;
            case "2.0-2.5":
              return odds >= 2.0 && odds <= 2.5;
            case "2.5-3.0":
              return odds >= 2.5 && odds <= 3.0;
            case "3.0-4.0":
              return odds >= 3.0 && odds <= 4.0;
            case "4.0-5.0":
              return odds >= 4.0 && odds <= 5.0;
            case "5.0+":
              return odds >= 5.0;
            default:
              return true;
          }
        });
      });
    }

    // League/Country filter
    if (selectedLeague) {
      if (selectedLeague.startsWith("country-")) {
        const country = selectedLeague.replace("country-", "");
        filtered = filtered.filter(m => {
          // Extract country from league name (simple matching)
          const leagueLower = m.league.toLowerCase();
          const countryLower = country.toLowerCase();
          return leagueLower.includes(countryLower) || 
                 (country === "England" && (leagueLower.includes("premier") || leagueLower.includes("english"))) ||
                 (country === "Spain" && leagueLower.includes("la liga")) ||
                 (country === "Italy" && (leagueLower.includes("serie a") || leagueLower.includes("italian"))) ||
                 (country === "Germany" && (leagueLower.includes("bundesliga") || leagueLower.includes("german"))) ||
                 (country === "France" && (leagueLower.includes("ligue") || leagueLower.includes("french")));
        });
      } else {
        // Direct league name match
        filtered = filtered.filter(m => 
          m.league.toLowerCase().includes(selectedLeague.toLowerCase())
        );
      }
    }

    return filtered;
  }, [matches, selectedSport, selectedDateFilter, selectedOddsRange, selectedLeague]);

  // Group matches by league for Football
  const groupedMatches = useMemo(() => {
    if (selectedSport !== "Football") {
      // For non-Football sports, return as flat list
      return filteredMatches.map(match => ({ title: "", data: [match] }));
    }

    // Top leagues priority order
    const topLeagues = [
      "Premier League",
      "English Premier League",
      "La Liga",
      "Serie A",
      "Bundesliga",
      "Ligue 1",
      "Champions League",
      "Europa League",
      "Championship",
      "League One",
      "League Two",
    ];

    // Group Football matches by league
    const leagueMap = new Map<string, Match[]>();
    filteredMatches.forEach(match => {
      const league = match.league;
      if (!leagueMap.has(league)) {
        leagueMap.set(league, []);
      }
      leagueMap.get(league)!.push(match);
    });

    // Convert to section list format
    const allLeagues = Array.from(leagueMap.entries())
      .map(([league, matches]) => ({
        title: league,
        data: matches,
      }));

    // Sort: Top leagues first (by priority), then others alphabetically
    return allLeagues.sort((a, b) => {
      const aIndex = topLeagues.findIndex(tl => 
        a.title.toLowerCase().includes(tl.toLowerCase()) || 
        tl.toLowerCase().includes(a.title.toLowerCase())
      );
      const bIndex = topLeagues.findIndex(tl => 
        b.title.toLowerCase().includes(tl.toLowerCase()) || 
        tl.toLowerCase().includes(b.title.toLowerCase())
      );

      // Both are top leagues - sort by priority
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }
      // Only a is top league
      if (aIndex !== -1) {
        return -1;
      }
      // Only b is top league
      if (bIndex !== -1) {
        return 1;
      }
      // Neither is top league - sort alphabetically
      return a.title.localeCompare(b.title);
    });
  }, [filteredMatches, selectedSport]);

  const handleSelectOdds = (match: Match, selection: string, odds: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const existing = selectedMatches.find(s => s.match.id === match.id);
    if (existing) {
      if (existing.selection === selection) {
        setSelectedMatches(prev => prev.filter(s => s.match.id !== match.id));
      } else {
        setSelectedMatches(prev => 
          prev.map(s => s.match.id === match.id ? { match, selection, odds } : s)
        );
      }
    } else {
      setSelectedMatches(prev => [...prev, { match, selection, odds }]);
    }
  };

  const isSelected = (matchId: string, selection: string) => {
    return selectedMatches.some(s => s.match.id === matchId && s.selection === selection);
  };

  const formatTime = (dateString: string | Date) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    
    if (hours < 0) return "Live";
    if (hours < 24) return `${hours}h`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Parse match status to get half time and elapsed time
  const parseMatchStatus = (status: string) => {
    // Status format examples: "1T 35:41", "2T 22:10", "HT", "FT", "upcoming"
    if (!status || status === "upcoming") return null;
    
    const match = status.match(/(\d+)T\s+(\d+):(\d+)/);
    if (match) {
      return {
        half: `${match[1]}T`,
        elapsed: `${match[2]}:${match[3]}`,
      };
    }
    return null;
  };

  // Parse result to get scores
  const parseScores = (result: string | null | undefined) => {
    if (!result) return null;
    // Result format examples: "2-1", "4-0", "1-1"
    const match = result.match(/(\d+)-(\d+)/);
    if (match) {
      return {
        home: parseInt(match[1]),
        away: parseInt(match[2]),
      };
    }
    return null;
  };

  // Get country flag emoji based on league name
  const getCountryFlag = (league: string) => {
    const leagueLower = league.toLowerCase();
    if (leagueLower.includes("premier") || leagueLower.includes("english") || leagueLower.includes("england")) return "🏴󠁧󠁢󠁥󠁮󠁧󠁿";
    if (leagueLower.includes("la liga") || leagueLower.includes("spain") || leagueLower.includes("spanish")) return "🇪🇸";
    if (leagueLower.includes("bundesliga") || leagueLower.includes("germany") || leagueLower.includes("german")) return "🇩🇪";
    if (leagueLower.includes("serie a") || leagueLower.includes("italy") || leagueLower.includes("italian")) return "🇮🇹";
    if (leagueLower.includes("ligue") || leagueLower.includes("france") || leagueLower.includes("french")) return "🇫🇷";
    if (leagueLower.includes("brasil") || leagueLower.includes("brazil") || leagueLower.includes("copa")) return "🇧🇷";
    if (leagueLower.includes("argentina") || leagueLower.includes("superliga")) return "🇦🇷";
    if (leagueLower.includes("champions") || leagueLower.includes("europa")) return "🏆";
    return "⚽";
  };

  const renderMatch = ({ item: match }: { item: Match }) => {
    const statusInfo = parseMatchStatus(match.status);
    const scores = parseScores(match.result);
    const flag = getCountryFlag(match.league);
    const isHomeSelected = isSelected(match.id, "home");
    const isDrawSelected = match.drawOdds ? isSelected(match.id, "draw") : false;
    const isAwaySelected = isSelected(match.id, "away");

    return (
        <Card 
          style={styles.matchCard} 
          elevation={1}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("MatchDetail", { match, initialTab: "Markets" });
          }}
        >
          {/* Header Row */}
          <View style={styles.matchHeaderRow}>
            <View style={styles.leagueRow}>
              {match.sport !== "Football" && (
                <ThemedText style={styles.sportIcon}>{getSportIcon(match.sport)}</ThemedText>
              )}
              {match.sport === "Football" && (
                <ThemedText style={styles.flagEmoji}>{flag}</ThemedText>
              )}
          <ThemedText style={[styles.league, { color: theme.textSecondary }]}>
            {match.league}
          </ThemedText>
            </View>
            
            {match.isLive && statusInfo ? (
              <View style={styles.liveStatusContainer}>
                <View style={styles.liveIndicator} />
                <ThemedText style={styles.liveStatusText}>
                  {statusInfo.half} {statusInfo.elapsed}
                </ThemedText>
        </View>
            ) : (
        <ThemedText style={[styles.time, { color: theme.textSecondary }]}>
          {formatTime(match.startTime)}
        </ThemedText>
            )}
          </View>

          {/* Teams and Scores Row */}
          <View style={styles.matchContentRow}>
          <View style={styles.teamsRow}>
            <View style={styles.teamColumn}>
              <ThemedText style={styles.teamName} numberOfLines={1}>
                {match.homeTeam}
              </ThemedText>
              {scores && (
                <ThemedText style={styles.score}>{scores.home}</ThemedText>
              )}
      </View>

            {scores ? (
              <ThemedText style={[styles.scoreSeparator, { color: theme.text }]}>-</ThemedText>
            ) : (
        <ThemedText style={[styles.vs, { color: theme.textSecondary }]}>vs</ThemedText>
            )}
            
            <View style={styles.teamColumn}>
              <ThemedText style={styles.teamName} numberOfLines={1}>
                {match.awayTeam}
              </ThemedText>
              {scores && (
                <ThemedText style={styles.score}>{scores.away}</ThemedText>
              )}
            </View>
          </View>

          <Pressable
            onPress={(e) => {
              e.stopPropagation(); // Prevent parent Pressable from firing
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              navigation.navigate("MatchDetail", { match, initialTab: "Stats" });
            }}
            style={styles.statsButton}
          >
            <Feather name="bar-chart-2" size={18} color={theme.textSecondary} />
          </Pressable>
      </View>

        {/* Odds Row */}
        <View style={styles.oddsRow}>
          {/* 1 (Home) */}
          <View style={styles.oddsColumn}>
            <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>1</ThemedText>
        <Pressable
          style={[
                styles.oddsButtonCompact,
                isHomeSelected && styles.oddsButtonSelected,
                { 
                  backgroundColor: isHomeSelected ? "#4A90E2" : theme.backgroundSecondary,
                  borderColor: isHomeSelected ? "#4A90E2" : BrandColors.success,
                }
          ]}
              onPress={(e) => {
                e.stopPropagation(); // Prevent parent Pressable from firing
                handleSelectOdds(match, "home", match.homeOdds);
              }}
        >
              <ThemedText style={[
                styles.oddsValueCompact,
                { color: isHomeSelected ? "#FFFFFF" : theme.text }
              ]}>
            {match.homeOdds.toFixed(2)}
          </ThemedText>
        </Pressable>
          </View>

          {/* X (Draw) */}
          <View style={styles.oddsColumn}>
            <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>X</ThemedText>
        {match.drawOdds ? (
          <Pressable
            style={[
                  styles.oddsButtonCompact,
                  isDrawSelected && styles.oddsButtonSelected,
                  { 
                    backgroundColor: isDrawSelected ? "#4A90E2" : theme.backgroundSecondary,
                    borderColor: isDrawSelected ? "#4A90E2" : BrandColors.success,
                  }
            ]}
                onPress={(e) => {
                  e.stopPropagation(); // Prevent parent Pressable from firing
                  handleSelectOdds(match, "draw", match.drawOdds!);
                }}
          >
                <ThemedText style={[
                  styles.oddsValueCompact,
                  { color: isDrawSelected ? "#FFFFFF" : theme.text }
                ]}>
              {match.drawOdds.toFixed(2)}
            </ThemedText>
          </Pressable>
            ) : (
              <View style={[
                styles.oddsButtonCompact, 
                styles.oddsButtonLocked,
                { borderColor: BrandColors.success }
              ]}>
                <Feather name="lock" size={12} color={theme.textSecondary} />
              </View>
            )}
          </View>

          {/* 2 (Away) */}
          <View style={styles.oddsColumn}>
            <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>2</ThemedText>
        <Pressable
          style={[
                styles.oddsButtonCompact,
                isAwaySelected && styles.oddsButtonSelected,
                { 
                  backgroundColor: isAwaySelected ? "#4A90E2" : theme.backgroundSecondary,
                  borderColor: isAwaySelected ? "#4A90E2" : BrandColors.success,
                }
          ]}
              onPress={(e) => {
                e.stopPropagation(); // Prevent parent Pressable from firing
                handleSelectOdds(match, "away", match.awayOdds);
              }}
        >
              <ThemedText style={[
                styles.oddsValueCompact,
                { color: isAwaySelected ? "#FFFFFF" : theme.text }
              ]}>
            {match.awayOdds.toFixed(2)}
              </ThemedText>
            </Pressable>
          </View>

          <Pressable
            style={styles.moreMarketsButton}
            onPress={(e) => {
              e.stopPropagation(); // Prevent parent Pressable from firing
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              navigation.navigate("MatchDetail", { match, initialTab: "Markets" });
            }}
          >
            <ThemedText style={[styles.moreMarketsText, { color: BrandColors.primary }]}>
              +12
          </ThemedText>
        </Pressable>
      </View>
    </Card>
  );
  };

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.sportsContainer, { paddingTop: headerHeight + Spacing.sm }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sportsScroll}>
          {SPORTS.map((sport) => (
            <Pressable
              key={sport}
              style={[
                styles.sportPill,
                { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
                selectedSport === sport && { backgroundColor: BrandColors.primary, borderColor: BrandColors.primary },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedSport(sport);
              }}
            >
              <ThemedText style={styles.sportIcon}>{getSportIcon(sport)}</ThemedText>
              <ThemedText
                style={[
                  styles.sportText,
                  selectedSport === sport && styles.selectedSportText,
                ]}
              >
                {sport}
              </ThemedText>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : selectedSport === "Football" ? (
        <SectionList
          sections={groupedMatches}
          renderItem={renderMatch}
          renderSectionHeader={({ section: { title } }) => 
            title ? (
              <View style={[styles.leagueHeader, { backgroundColor: theme.backgroundDefault, borderBottomColor: theme.border }]}>
                <ThemedText style={[styles.leagueHeaderText, { color: theme.text }]}>
                  {title}
                </ThemedText>
              </View>
            ) : null
          }
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarHeight + Spacing.xl + 80 },
          ]}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={BrandColors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name="calendar" size={48} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No matches available
              </ThemedText>
            </View>
          }
          stickySectionHeadersEnabled={false}
        />
      ) : (
        <FlatList
          data={filteredMatches}
          renderItem={renderMatch}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarHeight + Spacing.xl + 80 },
          ]}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={BrandColors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name="calendar" size={48} color={theme.textSecondary} />
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No matches available
              </ThemedText>
            </View>
          }
        />
      )}

      {selectedMatches.length > 0 ? (
        <Pressable
          style={[styles.fab, Shadows.fab, { backgroundColor: BrandColors.primary, bottom: tabBarHeight + Spacing.xl }]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            // Always navigate to BetSlip - pool selections are handled separately in CreatePoolModal
            navigation.navigate("BetSlip", { selections: selectedMatches });
          }}
        >
          <Feather name="file-text" size={24} color="#FFFFFF" />
          <View style={styles.fabBadge}>
            <ThemedText style={styles.fabBadgeText}>{selectedMatches.length}</ThemedText>
          </View>
        </Pressable>
      ) : null}
      
      {/* A-Z Filter Sidebar */}
      <AZFilterSidebar
        visible={azFilterVisible}
        onClose={() => setAzFilterVisible(false)}
        selectedOddsRange={selectedOddsRange}
        selectedSport={selectedSport !== "All" ? selectedSport.toLowerCase() : null}
        selectedLeague={selectedLeague}
        onFilterSelect={(filterType, filterValue) => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          // Apply filter based on type
          if (filterType === "sport") {
            if (filterValue.startsWith("country-")) {
              // League/Country filter
              setSelectedLeague(filterValue);
            } else if (filterValue === "") {
              // Clear sport filter
              setSelectedSport("All");
              setSelectedLeague(null);
            } else {
              // Sport filter
              const sportMap: Record<string, string> = {
                "football": "Football",
                "basketball": "Basketball",
                "tennis": "Tennis",
                "cricket": "Cricket",
              };
              setSelectedSport(sportMap[filterValue] || "All");
              // Clear league filter when sport changes
              setSelectedLeague(null);
            }
          } else if (filterType === "odds") {
            if (filterValue === "All" || filterValue === "") {
              setSelectedOddsRange(null);
            } else {
              setSelectedOddsRange(filterValue);
            }
          }
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  sportsContainer: {
    paddingBottom: Spacing.sm,
  },
  sportsScroll: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  sportPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  sportIcon: {
    fontSize: 16,
  },
  sportText: {
    fontSize: 14,
    fontWeight: "500",
  },
  selectedSportText: {
    color: "#FFFFFF",
  },
  listContent: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  matchCard: {
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  matchHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  leagueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    flex: 1,
  },
  sportIcon: {
    fontSize: 16,
  },
  flagEmoji: {
    fontSize: 16,
  },
  league: {
    fontSize: 12,
    fontWeight: "500",
  },
  liveStatusContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  liveIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4CAF50",
  },
  liveStatusText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4CAF50",
  },
  time: {
    fontSize: 12,
  },
  matchContentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  teamsRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: Spacing.sm,
  },
  teamColumn: {
    flex: 1,
    alignItems: "center",
  },
  teamName: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: Spacing.xs / 2,
  },
  score: {
    fontSize: 18,
    fontWeight: "700",
    color: BrandColors.primary,
  },
  scoreSeparator: {
    fontSize: 16,
    fontWeight: "600",
  },
  vs: {
    fontSize: 11,
  },
  statsButton: {
    padding: Spacing.xs,
    marginLeft: Spacing.sm,
  },
  leagueHeader: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  leagueHeaderText: {
    fontSize: 14,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  oddsRow: {
    flexDirection: "row",
    gap: Spacing.md,
    justifyContent: "space-between",
    alignItems: "center",
  },
  oddsColumn: {
    flex: 1,
    alignItems: "center",
    gap: Spacing.xs,
  },
  oddsLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  oddsButtonCompact: {
    width: "100%",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 36,
    borderWidth: 1,
    borderColor: BrandColors.success,
  },
  oddsButtonSelected: {
    backgroundColor: "#4A90E2",
  },
  oddsButtonLocked: {
    opacity: 0.5,
    justifyContent: "center",
    alignItems: "center",
  },
  oddsValueCompact: {
    fontSize: 13,
    fontWeight: "600",
  },
  moreMarketsButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginLeft: Spacing.xs,
  },
  moreMarketsText: {
    fontSize: 12,
    fontWeight: "600",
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
  fab: {
    position: "absolute",
    right: Spacing.xl,
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  fabBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: BrandColors.accent,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  fabBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});

