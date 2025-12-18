import React, { useState } from "react";
import { View, StyleSheet, TextInput, ActivityIndicator, Alert } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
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
import { apiRequest, queryClient } from "@/lib/query-client";
import type { Match } from "@shared/schema";

export default function CreatePoolModal() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuthContext();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [minContribution, setMinContribution] = useState("10");
  const [hoursUntilDeadline, setHoursUntilDeadline] = useState("24");

  const { data: matches = [] } = useQuery<Match[]>({
    queryKey: ["/api/matches"],
  });

  const createPoolMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not logged in");
      if (!title.trim()) throw new Error("Title is required");
      if (!targetAmount || parseFloat(targetAmount) <= 0) throw new Error("Invalid target amount");

      const deadline = new Date();
      deadline.setHours(deadline.getHours() + parseInt(hoursUntilDeadline));

      const sampleMatch = matches[0];
      const betSlipData = sampleMatch ? {
        selections: [{
          matchId: sampleMatch.id,
          selection: "home",
          odds: sampleMatch.homeOdds,
          teams: `${sampleMatch.homeTeam} vs ${sampleMatch.awayTeam}`,
        }],
      } : { selections: [] };

      await apiRequest("POST", "/api/pools", {
        creatorId: user.id,
        title: title.trim(),
        description: description.trim() || null,
        targetAmount: parseFloat(targetAmount),
        minContribution: parseFloat(minContribution) || 10,
        maxContribution: null,
        deadline: deadline.toISOString(),
        status: "active",
        betSlipData,
        totalOdds: sampleMatch?.homeOdds || 2.0,
        result: null,
      });
    },
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/pools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
      Alert.alert("Pool Created!", "Your community pool is now live", [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message);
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

        <View style={styles.row}>
          <View style={[styles.formGroup, styles.halfWidth]}>
            <ThemedText style={styles.label}>Target Amount ($)</ThemedText>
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
            <ThemedText style={styles.label}>Min Contribution ($)</ThemedText>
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
            <ThemedText style={styles.previewValue}>${targetAmount || "0"}</ThemedText>
          </View>
          <View style={styles.previewRow}>
            <ThemedText style={[styles.previewLabel, { color: theme.textSecondary }]}>Min Entry</ThemedText>
            <ThemedText style={styles.previewValue}>${minContribution || "10"}</ThemedText>
          </View>
          <View style={styles.previewRow}>
            <ThemedText style={[styles.previewLabel, { color: theme.textSecondary }]}>Closes In</ThemedText>
            <ThemedText style={styles.previewValue}>{hoursUntilDeadline} hours</ThemedText>
          </View>
        </Card>

        <Button
          onPress={() => createPoolMutation.mutate()}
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
});
