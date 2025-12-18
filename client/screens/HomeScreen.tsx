import React, { useState } from "react";
import { View, StyleSheet, ScrollView, Pressable, FlatList, RefreshControl, ActivityIndicator } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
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

const SPORTS = ["All", "Football", "Basketball", "Tennis", "Cricket"];

export default function HomeScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedMatches, setSelectedMatches] = useState<{ match: Match; selection: string; odds: number }[]>([]);

  const { data: matches = [], isLoading, refetch, isRefetching } = useQuery<Match[]>({
    queryKey: ["/api/matches"],
  });

  const filteredMatches = selectedSport === "All" 
    ? matches 
    : matches.filter(m => m.sport === selectedSport);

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

  const renderMatch = ({ item: match }: { item: Match }) => (
    <Card style={styles.matchCard} elevation={1}>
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
        <ThemedText style={styles.teamName}>{match.homeTeam}</ThemedText>
        <ThemedText style={[styles.vs, { color: theme.textSecondary }]}>vs</ThemedText>
        <ThemedText style={styles.teamName}>{match.awayTeam}</ThemedText>
      </View>

      <View style={styles.oddsContainer}>
        <Pressable
          style={[
            styles.oddsButton,
            { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
            isSelected(match.id, "home") && { backgroundColor: BrandColors.primary, borderColor: BrandColors.primary },
          ]}
          onPress={() => handleSelectOdds(match, "home", match.homeOdds)}
        >
          <ThemedText style={[styles.oddsLabel, isSelected(match.id, "home") && styles.selectedText]}>
            1
          </ThemedText>
          <ThemedText style={[styles.oddsValue, isSelected(match.id, "home") && styles.selectedText]}>
            {match.homeOdds.toFixed(2)}
          </ThemedText>
        </Pressable>

        {match.drawOdds ? (
          <Pressable
            style={[
              styles.oddsButton,
              { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
              isSelected(match.id, "draw") && { backgroundColor: BrandColors.primary, borderColor: BrandColors.primary },
            ]}
            onPress={() => handleSelectOdds(match, "draw", match.drawOdds!)}
          >
            <ThemedText style={[styles.oddsLabel, isSelected(match.id, "draw") && styles.selectedText]}>
              X
            </ThemedText>
            <ThemedText style={[styles.oddsValue, isSelected(match.id, "draw") && styles.selectedText]}>
              {match.drawOdds.toFixed(2)}
            </ThemedText>
          </Pressable>
        ) : null}

        <Pressable
          style={[
            styles.oddsButton,
            { backgroundColor: theme.backgroundSecondary, borderColor: theme.border },
            isSelected(match.id, "away") && { backgroundColor: BrandColors.primary, borderColor: BrandColors.primary },
          ]}
          onPress={() => handleSelectOdds(match, "away", match.awayOdds)}
        >
          <ThemedText style={[styles.oddsLabel, isSelected(match.id, "away") && styles.selectedText]}>
            2
          </ThemedText>
          <ThemedText style={[styles.oddsValue, isSelected(match.id, "away") && styles.selectedText]}>
            {match.awayOdds.toFixed(2)}
          </ThemedText>
        </Pressable>
      </View>
    </Card>
  );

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
            navigation.navigate("BetSlip", { selections: selectedMatches });
          }}
        >
          <Feather name="file-text" size={24} color="#FFFFFF" />
          <View style={styles.fabBadge}>
            <ThemedText style={styles.fabBadgeText}>{selectedMatches.length}</ThemedText>
          </View>
        </Pressable>
      ) : null}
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
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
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
    padding: Spacing.lg,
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
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  teamName: {
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  vs: {
    fontSize: 12,
    marginHorizontal: Spacing.sm,
  },
  oddsContainer: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  oddsButton: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    borderWidth: 1,
  },
  oddsLabel: {
    fontSize: 11,
    fontWeight: "500",
    opacity: 0.7,
    marginBottom: 2,
  },
  oddsValue: {
    fontSize: 15,
    fontWeight: "700",
  },
  selectedText: {
    color: "#FFFFFF",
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
