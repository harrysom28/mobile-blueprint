import React, { useState, useEffect, useRef } from "react";
import { View, StyleSheet, ScrollView, Pressable, Animated, Dimensions, TextInput } from "react-native";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import type { Match } from "@shared/schema";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const SIDEBAR_WIDTH = SCREEN_WIDTH * 0.85;

interface DateFilter {
  id: string;
  label: string;
  count: number;
}

interface LeagueItem {
  name: string;
  icon: string;
  count: number;
}

interface SportCategory {
  id: string;
  name: string;
  icon: string;
  count: number;
  subCategories?: {
    topLeagues?: LeagueItem[];
    allCountries?: LeagueItem[];
  };
}

interface AZFilterSidebarProps {
  visible: boolean;
  onClose: () => void;
  onFilterSelect?: (filterType: string, filterValue: string) => void;
  selectedOddsRange?: string | null;
  selectedSport?: string | null;
  selectedLeague?: string | null;
}

export default function AZFilterSidebar({ 
  visible, 
  onClose, 
  onFilterSelect,
  selectedOddsRange: propSelectedOddsRange,
  selectedSport: propSelectedSport,
  selectedLeague: propSelectedLeague,
}: AZFilterSidebarProps) {
  const { theme } = useTheme();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const styles = createStyles(theme);
  
  // Use props if provided, otherwise use local state
  const [localOddsRange, setLocalOddsRange] = useState<string>("All");
  const [localSport, setLocalSport] = useState<string | null>(null);
  
  const selectedOddsRange = propSelectedOddsRange ?? localOddsRange;
  const selectedSport = propSelectedSport ?? localSport;
  const [showOddsPicker, setShowOddsPicker] = useState(false);
  
  // Sync local state when props change
  useEffect(() => {
    if (propSelectedOddsRange !== undefined) {
      setLocalOddsRange(propSelectedOddsRange);
    }
    if (propSelectedSport !== undefined) {
      setLocalSport(propSelectedSport);
    }
  }, [propSelectedOddsRange, propSelectedSport]);
  
  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  const { data: matches = [] } = useQuery<Match[]>({
    queryKey: ["/api/matches"],
  });


  // Calculate sport counts - Football first, then others
  const getSportCategories = (): SportCategory[] => {
    const sportCounts = new Map<string, number>();
    matches.forEach(m => {
      sportCounts.set(m.sport, (sportCounts.get(m.sport) || 0) + 1);
    });

    const leagueCounts = new Map<string, number>();
    const countryCounts = new Map<string, number>();
    
    matches.forEach(m => {
      if (m.sport === "Football") {
        leagueCounts.set(m.league, (leagueCounts.get(m.league) || 0) + 1);
        
        // Extract country from league name
        const league = m.league.toLowerCase();
        if (league.includes("england") || league.includes("premier") || league.includes("championship")) {
          countryCounts.set("England", (countryCounts.get("England") || 0) + 1);
        } else if (league.includes("italy") || league.includes("serie")) {
          countryCounts.set("Italy", (countryCounts.get("Italy") || 0) + 1);
        } else if (league.includes("spain") || league.includes("la liga")) {
          countryCounts.set("Spain", (countryCounts.get("Spain") || 0) + 1);
        } else if (league.includes("germany") || league.includes("bundesliga")) {
          countryCounts.set("Germany", (countryCounts.get("Germany") || 0) + 1);
        } else if (league.includes("france") || league.includes("ligue")) {
          countryCounts.set("France", (countryCounts.get("France") || 0) + 1);
        } else if (league.includes("netherlands") || league.includes("eredivisie")) {
          countryCounts.set("Netherlands", (countryCounts.get("Netherlands") || 0) + 1);
        } else if (league.includes("portugal") || league.includes("primeira")) {
          countryCounts.set("Portugal", (countryCounts.get("Portugal") || 0) + 1);
        } else if (league.includes("belgium")) {
          countryCounts.set("Belgium", (countryCounts.get("Belgium") || 0) + 1);
        } else if (league.includes("turkey") || league.includes("süper")) {
          countryCounts.set("Turkey", (countryCounts.get("Turkey") || 0) + 1);
        } else if (league.includes("brazil") || league.includes("brasileirão")) {
          countryCounts.set("Brazil", (countryCounts.get("Brazil") || 0) + 1);
        } else if (league.includes("argentina")) {
          countryCounts.set("Argentina", (countryCounts.get("Argentina") || 0) + 1);
        } else if (league.includes("mexico") || league.includes("liga mx")) {
          countryCounts.set("Mexico", (countryCounts.get("Mexico") || 0) + 1);
        } else if (league.includes("usa") || league.includes("mls")) {
          countryCounts.set("USA", (countryCounts.get("USA") || 0) + 1);
        } else if (league.includes("australia")) {
          countryCounts.set("Australia", (countryCounts.get("Australia") || 0) + 1);
        }
      }
    });

    const getSportIcon = (sport: string) => {
      switch (sport) {
        case "Football": return "⚽";
        case "Basketball": return "🏀";
        case "Tennis": return "🎾";
        case "Cricket": return "🏏";
        case "Baseball": return "⚾";
        case "Rugby": return "🏉";
        case "Boxing": return "🥊";
        case "MMA": return "🥋";
        case "Ice Hockey": return "🏒";
        case "Volleyball": return "🏐";
        case "American Football": return "🏈";
        case "Golf": return "⛳";
        default: return "🏆";
      }
    };

    const getCountryIcon = (country: string) => {
      const flags: Record<string, string> = {
        "England": "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
        "Italy": "🇮🇹",
        "Spain": "🇪🇸",
        "Germany": "🇩🇪",
        "France": "🇫🇷",
        "Netherlands": "🇳🇱",
        "Portugal": "🇵🇹",
        "Belgium": "🇧🇪",
        "Turkey": "🇹🇷",
        "Brazil": "🇧🇷",
        "Argentina": "🇦🇷",
        "Mexico": "🇲🇽",
        "USA": "🇺🇸",
        "Australia": "🇦🇺",
        "Japan": "🇯🇵",
        "South Korea": "🇰🇷",
        "China": "🇨🇳",
        "Russia": "🇷🇺",
        "Scotland": "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
        "Greece": "🇬🇷",
        "Switzerland": "🇨🇭",
        "Austria": "🇦🇹",
        "Denmark": "🇩🇰",
        "Sweden": "🇸🇪",
        "Norway": "🇳🇴",
        "Poland": "🇵🇱",
        "Czech Republic": "🇨🇿",
        "Croatia": "🇭🇷",
        "Serbia": "🇷🇸",
        "Ukraine": "🇺🇦",
        "Romania": "🇷🇴",
        "Colombia": "🇨🇴",
        "Chile": "🇨🇱",
        "Peru": "🇵🇪",
        "Ecuador": "🇪🇨",
        "Uruguay": "🇺🇾",
        "Paraguay": "🇵🇾",
        "South Africa": "🇿🇦",
        "Egypt": "🇪🇬",
        "Morocco": "🇲🇦",
        "Tunisia": "🇹🇳",
        "Algeria": "🇩🇿",
        "Saudi Arabia": "🇸🇦",
        "UAE": "🇦🇪",
        "Qatar": "🇶🇦",
        "India": "🇮🇳",
        "Thailand": "🇹🇭",
        "Vietnam": "🇻🇳",
        "Indonesia": "🇮🇩",
        "Malaysia": "🇲🇾",
        "Singapore": "🇸🇬",
      };
      return flags[country] || "🏴";
    };

    // Top Leagues - Major recognizable leagues
    const topLeaguesCountries = ["England", "Italy", "Spain", "Germany", "France"];
    const topLeagues = topLeaguesCountries
      .map(country => ({
        name: country,
        icon: getCountryIcon(country),
        count: countryCounts.get(country) || 0,
      }))
      .filter(league => league.count > 0)
      .sort((a, b) => b.count - a.count);

    // A-Z Countries - Simple alphabetical list (no letter grouping)
    const allCountries = Array.from(countryCounts.entries())
      .map(([country, count]) => ({
        name: country,
        icon: getCountryIcon(country),
        count,
      }))
      .filter(country => country.count > 0) // Only show countries with active markets
      .sort((a, b) => a.name.localeCompare(b.name)); // Alphabetical order

    // Sort sports - Football first, then others
    const sportsArray = Array.from(sportCounts.entries());
    const footballIndex = sportsArray.findIndex(([sport]) => sport === "Football");
    const sortedSports = footballIndex >= 0
      ? [
          sportsArray[footballIndex],
          ...sportsArray.slice(0, footballIndex),
          ...sportsArray.slice(footballIndex + 1),
        ]
      : sportsArray;

    return sortedSports.map(([sport, count]) => ({
      id: sport.toLowerCase(),
      name: sport,
      icon: getSportIcon(sport),
      count,
      subCategories: sport === "Football" ? {
        topLeagues,
        allCountries,
      } : undefined,
    }));
  };

  const sportCategories = getSportCategories();

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -SIDEBAR_WIDTH,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const handleSportSelect = (sportId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newValue = selectedSport === sportId ? null : sportId; // Toggle if same sport clicked
    setLocalSport(newValue);
    if (onFilterSelect) {
      onFilterSelect("sport", newValue || "");
    }
    // Don't close modal - allow multiple filter selections
  };
  
  const handleLeagueSelect = (leagueId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const leagueValue = `country-${leagueId}`;
    const newValue = propSelectedLeague === leagueValue ? null : leagueValue; // Toggle if same league clicked
    if (onFilterSelect) {
      onFilterSelect("sport", newValue || "");
    }
    // Don't close modal - allow multiple filter selections
  };

  const oddsRanges = [
    { label: "All", value: "All", min: 0, max: 999 },
    { label: "1.0 - 1.5", value: "1.0-1.5", min: 1.0, max: 1.5 },
    { label: "1.5 - 2.0", value: "1.5-2.0", min: 1.5, max: 2.0 },
    { label: "2.0 - 2.5", value: "2.0-2.5", min: 2.0, max: 2.5 },
    { label: "2.5 - 3.0", value: "2.5-3.0", min: 2.5, max: 3.0 },
    { label: "3.0 - 4.0", value: "3.0-4.0", min: 3.0, max: 4.0 },
    { label: "4.0 - 5.0", value: "4.0-5.0", min: 4.0, max: 5.0 },
    { label: "5.0+", value: "5.0+", min: 5.0, max: 999 },
  ];

  const handleOddsRangeSelect = (range: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newValue = selectedOddsRange === range ? "All" : range; // Toggle between selected and "All"
    setLocalOddsRange(newValue);
    setShowOddsPicker(false);
    if (onFilterSelect) {
      onFilterSelect("odds", newValue);
    }
    // Don't close modal - allow multiple filter selections
  };

  if (!visible) return null;

  return (
    <View style={styles.container}>
      {/* Overlay */}
      <Animated.View
        style={[
          styles.overlay,
          {
            opacity: overlayOpacity,
          },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Sidebar */}
      <Animated.View
        style={[
          styles.sidebar,
          {
            transform: [{ translateX: slideAnim }],
            backgroundColor: theme.backgroundDefault,
            top: headerHeight,
          },
        ]}
      >
        <ThemedView style={styles.sidebarContent}>
          {/* Header */}
          <View style={styles.headerContainer}>
            <View style={styles.header}>
              <Pressable
                style={({ pressed }) => [
                  styles.closeButton,
                  {
                    backgroundColor: pressed ? theme.backgroundTertiary : theme.backgroundSecondary,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  }
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onClose();
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="x" size={20} color={theme.text} />
              </Pressable>
              <ThemedText style={styles.headerTitle}>Filters</ThemedText>
              <View style={{ width: 44 }} />
            </View>
          </View>

          {/* Content - Scrollable area */}
          <View style={styles.scrollContainer}>
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: tabBarHeight + Spacing.xl },
              ]}
              showsVerticalScrollIndicator={true}
              contentOffset={{ x: 0, y: 0 }}
            >
              {/* Odds Range */}
              <View style={styles.section}>
                <ThemedText style={styles.sectionTitle}>Odds Range</ThemedText>
                <Pressable
                  style={styles.oddsInput}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowOddsPicker(!showOddsPicker);
                  }}
                >
                  <ThemedText style={styles.oddsInputText}>
                    {oddsRanges.find(r => r.value === selectedOddsRange)?.label || "All"}
                  </ThemedText>
                  <Feather 
                    name={showOddsPicker ? "chevron-up" : "chevron-down"} 
                    size={16} 
                    color={theme.textSecondary} 
                  />
                </Pressable>
                
                {showOddsPicker && (
                  <View style={styles.oddsPickerContainer}>
                    {oddsRanges.map((range) => {
                      const isSelected = selectedOddsRange === range.value;
                      return (
                        <Pressable
                          key={range.value}
                          style={[
                            styles.oddsPickerItem,
                            isSelected && styles.oddsPickerItemSelected,
                          ]}
                          onPress={() => handleOddsRangeSelect(range.value)}
                        >
                          <ThemedText
                            style={[
                              styles.oddsPickerText,
                              isSelected && styles.oddsPickerTextSelected,
                            ]}
                          >
                            {range.label}
                          </ThemedText>
                          {isSelected && (
                            <Feather name="check" size={16} color={theme.text} />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Sports Categories */}
              <View style={styles.section}>
                {sportCategories.map((sport) => {
                  const isSelected = selectedSport === sport.id;
                  return (
                    <View key={sport.id}>
                      <Pressable
                        style={[
                          styles.sportRow,
                          isSelected && styles.sportRowSelected,
                        ]}
                        onPress={() => handleSportSelect(sport.id)}
                      >
                        <View style={styles.sportLeft}>
                          <ThemedText style={styles.sportIcon}>{sport.icon}</ThemedText>
                          <ThemedText
                            style={[
                              styles.sportName,
                              isSelected && styles.sportNameSelected,
                            ]}
                          >
                            {sport.name}
                          </ThemedText>
                        </View>
                        <ThemedText
                          style={[
                            styles.sportCount,
                            isSelected && styles.sportCountSelected,
                          ]}
                        >
                          {sport.count}
                        </ThemedText>
                      </Pressable>

                      {/* Sub-categories for Football (Top Leagues and A-Z) */}
                      {sport.subCategories && sport.name === "Football" && (
                        <View style={styles.subCategoryContainer}>
                          {/* Top Leagues Section */}
                          {sport.subCategories.topLeagues && sport.subCategories.topLeagues.length > 0 && (
                            <>
                              <View style={styles.subCategoryHeader}>
                                <ThemedText style={styles.subCategoryHeaderText}>Top Leagues</ThemedText>
                                <ThemedText style={styles.subCategoryHeaderCount}>
                                  {sport.subCategories.topLeagues.reduce((sum, cat) => sum + cat.count, 0)}
                                </ThemedText>
                              </View>
                              {sport.subCategories.topLeagues.map((league) => {
                                const leagueId = `country-${league.name}`;
                                const isLeagueSelected = propSelectedLeague === leagueId;
                                return (
                                  <Pressable
                                    key={league.name}
                                    style={[
                                      styles.subCategoryRow,
                                      isLeagueSelected && styles.subCategoryRowSelected
                                    ]}
                                    onPress={() => handleLeagueSelect(league.name)}
                                  >
                                    <ThemedText style={styles.subCategoryIcon}>{league.icon}</ThemedText>
                                    <ThemedText style={styles.subCategoryText}>{league.name}</ThemedText>
                                    <ThemedText style={styles.subCategoryCount}>{league.count}</ThemedText>
                                  </Pressable>
                                );
                              })}
                            </>
                          )}

                          {/* A-Z Countries Section */}
                          {sport.subCategories.allCountries && sport.subCategories.allCountries.length > 0 && (
                            <>
                              <View style={styles.subCategoryHeader}>
                                <ThemedText style={styles.subCategoryHeaderText}>A-Z</ThemedText>
                              </View>
                              {sport.subCategories.allCountries.map((country) => {
                                const countryId = `country-${country.name}`;
                                const isCountrySelected = propSelectedLeague === countryId;
                                return (
                                  <Pressable
                                    key={country.name}
                                    style={[
                                      styles.subCategoryRow,
                                      isCountrySelected && styles.subCategoryRowSelected
                                    ]}
                                    onPress={() => handleLeagueSelect(country.name)}
                                  >
                                    <ThemedText style={styles.subCategoryIcon}>{country.icon}</ThemedText>
                                    <ThemedText style={styles.subCategoryText}>{country.name}</ThemedText>
                                    <ThemedText style={styles.subCategoryCount}>{country.count}</ThemedText>
                                  </Pressable>
                                );
                              })}
                            </>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </ThemedView>
      </Animated.View>
    </View>
  );
}

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  sidebar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: SIDEBAR_WIDTH,
    shadowColor: "#000",
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  sidebarContent: {
    flex: 1,
    flexDirection: "column",
    backgroundColor: theme.backgroundDefault,
  },
  scrollWrapper: {
    flex: 1,
    flexDirection: "row",
  },
  scrollContainer: {
    flex: 1,
    minHeight: 0,
  },
  headerContainer: {
    backgroundColor: theme.backgroundDefault,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    zIndex: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: 0,
    minHeight: 40,
  },
  closeButton: {
    padding: Spacing.xs,
    borderRadius: BorderRadius.sm,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 0,
    borderWidth: 1,
    borderColor: theme.border,
    zIndex: 11,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.text,
    flex: 1,
    textAlign: "center",
  },
  scrollContainer: {
    flex: 1,
    minHeight: 0,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 0,
    paddingBottom: Spacing.xl,
  },
  section: {
    marginBottom: 0,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.text,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.lg,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  filterRowSelected: {
    backgroundColor: BrandColors.accent,
  },
  filterRowText: {
    fontSize: 15,
    color: theme.text,
    fontWeight: "500",
  },
  filterRowTextSelected: {
    color: theme.text,
    fontWeight: "600",
  },
  filterRowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  filterCount: {
    fontSize: 13,
    color: theme.textSecondary,
  },
  filterCountSelected: {
    color: theme.text,
  },
  oddsInput: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: theme.backgroundSecondary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    marginHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: theme.border,
  },
  oddsInputText: {
    fontSize: 15,
    color: theme.text,
  },
  oddsPickerContainer: {
    backgroundColor: theme.backgroundSecondary,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.xs,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: "hidden",
  },
  oddsPickerItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  oddsPickerItemSelected: {
    backgroundColor: BrandColors.accent,
  },
  oddsPickerText: {
    fontSize: 14,
    color: theme.text,
  },
  oddsPickerTextSelected: {
    color: theme.text,
    fontWeight: "600",
  },
  sportRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  sportRowSelected: {
    backgroundColor: BrandColors.accent,
  },
  sportLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  sportIcon: {
    fontSize: 20,
  },
  sportName: {
    fontSize: 15,
    color: theme.text,
    fontWeight: "500",
  },
  sportNameSelected: {
    color: theme.text,
    fontWeight: "600",
  },
  sportCount: {
    fontSize: 15,
    color: theme.textSecondary,
    fontWeight: "600",
  },
  sportCountSelected: {
    color: theme.text,
    fontWeight: "700",
  },
  subCategoryContainer: {
    backgroundColor: theme.backgroundTertiary,
    paddingLeft: Spacing.xl * 2,
  },
  subCategoryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  subCategoryHeaderText: {
    fontSize: 14,
    color: theme.text,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  subCategoryHeaderCount: {
    fontSize: 14,
    color: theme.textSecondary,
    fontWeight: "500",
  },
  subCategoryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  subCategoryRowSelected: {
    backgroundColor: BrandColors.accent,
  },
  subCategoryIcon: {
    fontSize: 18,
  },
  subCategoryText: {
    fontSize: 14,
    color: theme.text,
    flex: 1,
  },
  subCategoryCount: {
    fontSize: 14,
    color: theme.textSecondary,
    fontWeight: "500",
  },
});
