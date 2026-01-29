import React, { useState, useMemo } from "react";
import { View, StyleSheet, FlatList, TextInput, Pressable, ActivityIndicator } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Match, User } from "@shared/schema";

type SearchResult = {
  type: "match" | "user";
  data: Match | User;
};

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

export default function SearchScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "matches" | "users">("all");

  // Search matches
  const { data: matches = [], isLoading: matchesLoading } = useQuery<Match[]>({
    queryKey: ["/api/matches", "search", searchQuery],
    queryFn: async () => {
      if (!searchQuery.trim()) return [];
      const baseUrl = getApiUrl();
      const url = new URL("/api/matches", baseUrl);
      url.searchParams.set("search", searchQuery);
      const response = await fetch(url.toString(), { credentials: "include" });
      if (!response.ok) return [];
      return await response.json();
    },
    enabled: searchQuery.trim().length > 0 && (activeTab === "all" || activeTab === "matches"),
  });

  // Search users
  const { data: users = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/users", "search", searchQuery],
    queryFn: async () => {
      if (!searchQuery.trim()) return [];
      const baseUrl = getApiUrl();
      const url = new URL("/api/users/search", baseUrl);
      url.searchParams.set("q", searchQuery);
      const response = await fetch(url.toString(), { credentials: "include" });
      if (!response.ok) return [];
      return await response.json();
    },
    enabled: searchQuery.trim().length > 0 && (activeTab === "all" || activeTab === "users"),
  });

  const isLoading = matchesLoading || usersLoading;

  // Combine results
  const searchResults = useMemo<SearchResult[]>(() => {
    const results: SearchResult[] = [];
    
    if (activeTab === "all" || activeTab === "matches") {
      matches.forEach((match) => {
        results.push({ type: "match", data: match });
      });
    }
    
    if (activeTab === "all" || activeTab === "users") {
      users.forEach((user) => {
        results.push({ type: "user", data: user });
      });
    }
    
    return results;
  }, [matches, users, activeTab]);

  const renderMatch = (match: Match) => (
    <Card style={styles.resultCard} elevation={1}>
      <Pressable
        style={styles.resultContent}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          navigation.navigate("MatchDetail", { match, initialTab: "Markets" });
        }}
      >
        <View style={styles.matchInfo}>
          <View style={styles.matchHeader}>
            <ThemedText style={styles.sportIcon}>{getSportIcon(match.sport)}</ThemedText>
            <ThemedText style={styles.matchTeams} numberOfLines={1}>
              {match.homeTeam} vs {match.awayTeam}
            </ThemedText>
          </View>
          <ThemedText style={[styles.matchLeague, { color: theme.textSecondary }]}>
            {match.league}
          </ThemedText>
          <ThemedText style={[styles.matchTime, { color: theme.textDisabled }]}>
            {new Date(match.startTime).toLocaleDateString()}
          </ThemedText>
        </View>
        <View style={styles.matchOdds}>
          <ThemedText style={[styles.oddsLabel, { color: theme.textSecondary }]}>Odds</ThemedText>
          <ThemedText style={[styles.oddsValue, { color: BrandColors.primary }]}>
            {match.homeOdds.toFixed(2)} / {match.awayOdds.toFixed(2)}
          </ThemedText>
        </View>
      </Pressable>
    </Card>
  );

  const renderUser = (user: User) => (
    <Card style={styles.resultCard} elevation={1}>
      <Pressable
        style={styles.resultContent}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          // Navigate to Profile tab (currently shows current user's profile)
          // TODO: Implement user profile view screen for viewing other users
          navigation.navigate("Main", { screen: "Profile" });
        }}
      >
        <Avatar index={user.avatarIndex} size={48} />
        <View style={styles.userInfo}>
          <ThemedText style={styles.userName}>{user.displayName}</ThemedText>
          <ThemedText style={[styles.userUsername, { color: theme.textSecondary }]}>
            @{user.username}
          </ThemedText>
          <View style={styles.userStats}>
            <ThemedText style={[styles.userStat, { color: theme.textDisabled }]}>
              {user.totalBets || 0} bets • {user.wonBets || 0} wins
            </ThemedText>
          </View>
        </View>
        <Feather name="chevron-right" size={20} color={theme.textSecondary} />
      </Pressable>
    </Card>
  );

  const renderResult = ({ item }: { item: SearchResult }) => {
    if (item.type === "match") {
      return renderMatch(item.data as Match);
    } else {
      return renderUser(item.data as User);
    }
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
    },
    searchContainer: {
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },
    searchInputContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.backgroundSecondary,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
    },
    searchInput: {
      flex: 1,
      height: 44,
      fontSize: 16,
      color: theme.text,
      paddingVertical: 0,
    },
    clearButton: {
      padding: Spacing.xs,
    },
    tabsContainer: {
      flexDirection: "row",
      gap: Spacing.sm,
    },
    tab: {
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      borderRadius: BorderRadius.sm,
    },
    tabActive: {
      backgroundColor: BrandColors.primary,
    },
    tabInactive: {
      backgroundColor: theme.backgroundSecondary,
    },
    tabText: {
      fontSize: 14,
      fontWeight: "600",
    },
    tabTextActive: {
      color: "#FFFFFF",
    },
    tabTextInactive: {
      color: theme.textSecondary,
    },
    listContent: {
      padding: Spacing.md,
      paddingBottom: Spacing.xl,
    },
    resultCard: {
      marginBottom: Spacing.md,
    },
    resultContent: {
      flexDirection: "row",
      alignItems: "center",
      padding: Spacing.md,
    },
    matchInfo: {
      flex: 1,
    },
    matchTeams: {
      fontSize: 16,
      fontWeight: "600",
      marginBottom: 4,
    },
    matchLeague: {
      fontSize: 14,
      marginBottom: 2,
    },
    matchTime: {
      fontSize: 12,
    },
    matchOdds: {
      alignItems: "flex-end",
      marginLeft: Spacing.md,
    },
    oddsLabel: {
      fontSize: 12,
      marginBottom: 2,
    },
    oddsValue: {
      fontSize: 14,
      fontWeight: "600",
    },
    userInfo: {
      flex: 1,
      marginLeft: Spacing.md,
    },
    userName: {
      fontSize: 16,
      fontWeight: "600",
      marginBottom: 2,
    },
    userUsername: {
      fontSize: 14,
      marginBottom: 4,
    },
    userStats: {
      flexDirection: "row",
    },
    userStat: {
      fontSize: 12,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: Spacing.xl,
    },
    emptyText: {
      fontSize: 16,
      textAlign: "center",
      marginTop: Spacing.md,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
  });

  return (
    <ThemedView style={styles.container}>
      <View
        style={[
          styles.searchContainer,
          {
            paddingTop: headerHeight + Spacing.md,
          },
        ]}
      >
        <View style={styles.searchInputContainer}>
          <Feather name="search" size={20} color={theme.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search matches, users..."
            placeholderTextColor={theme.textDisabled}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable
              style={styles.clearButton}
              onPress={() => {
                Haptics.selectionAsync();
                setSearchQuery("");
              }}
            >
              <Feather name="x" size={18} color={theme.textSecondary} />
            </Pressable>
          )}
        </View>

        <View style={styles.tabsContainer}>
          <Pressable
            style={[styles.tab, activeTab === "all" ? styles.tabActive : styles.tabInactive]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("all");
            }}
          >
            <ThemedText style={[styles.tabText, activeTab === "all" ? styles.tabTextActive : styles.tabTextInactive]}>
              All
            </ThemedText>
          </Pressable>
          <Pressable
            style={[styles.tab, activeTab === "matches" ? styles.tabActive : styles.tabInactive]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("matches");
            }}
          >
            <ThemedText style={[styles.tabText, activeTab === "matches" ? styles.tabTextActive : styles.tabTextInactive]}>
              Matches
            </ThemedText>
          </Pressable>
          <Pressable
            style={[styles.tab, activeTab === "users" ? styles.tabActive : styles.tabInactive]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("users");
            }}
          >
            <ThemedText style={[styles.tabText, activeTab === "users" ? styles.tabTextActive : styles.tabTextInactive]}>
              Users
            </ThemedText>
          </Pressable>
        </View>
      </View>

      {isLoading && searchQuery.trim().length > 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : searchQuery.trim().length === 0 ? (
        <View
          style={[
            styles.emptyContainer,
            {
              paddingTop: Spacing.xl,
              paddingBottom: tabBarHeight + Spacing.xl,
            },
          ]}
        >
          <Feather name="search" size={48} color={theme.textSecondary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            Search for matches or users
          </ThemedText>
          <ThemedText style={[styles.emptyText, { color: theme.textDisabled, fontSize: 14, marginTop: Spacing.sm }]}>
            Start typing to see results
          </ThemedText>
        </View>
      ) : searchResults.length === 0 ? (
        <View
          style={[
            styles.emptyContainer,
            {
              paddingTop: Spacing.xl,
              paddingBottom: tabBarHeight + Spacing.xl,
            },
          ]}
        >
          <Feather name="search" size={48} color={theme.textSecondary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            No results found
          </ThemedText>
          <ThemedText style={[styles.emptyText, { color: theme.textDisabled, fontSize: 14, marginTop: Spacing.sm }]}>
            Try a different search term
          </ThemedText>
        </View>
      ) : (
        <FlatList
          data={searchResults}
          renderItem={renderResult}
          keyExtractor={(item, index) => `${item.type}-${item.data.id || index}`}
          contentContainerStyle={[
            styles.listContent,
            {
              paddingBottom: tabBarHeight + Spacing.xl,
            },
          ]}
          scrollIndicatorInsets={{ bottom: insets.bottom }}
        />
      )}
    </ThemedView>
  );
}

