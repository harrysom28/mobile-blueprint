import React, { useState } from "react";
import { View, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator, Alert } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";
import type { ProfileStackParamList } from "@/navigation/ProfileStackNavigator";

const AVATAR_COUNT = 6;

export default function EditProfileScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { user, setUser } = useAuthContext();
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [selectedAvatarIndex, setSelectedAvatarIndex] = useState(user?.avatarIndex || 0);

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Not logged in");
      
      const updates: { displayName?: string; avatarIndex?: number } = {};
      if (displayName.trim() !== user.displayName) {
        updates.displayName = displayName.trim();
      }
      if (selectedAvatarIndex !== user.avatarIndex) {
        updates.avatarIndex = selectedAvatarIndex;
      }
      
      if (Object.keys(updates).length === 0) {
        throw new Error("No changes to save");
      }
      
      const response = await apiRequest("PUT", `/api/users/${user.id}`, updates);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to update profile");
      }
      return await response.json();
    },
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Success", "Profile updated successfully", [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    },
    onError: (error: Error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", error.message || "Failed to update profile");
    },
  });

  const handleSave = () => {
    if (!displayName.trim()) {
      Alert.alert("Error", "Display name cannot be empty");
      return;
    }
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateProfileMutation.mutate();
  };

  const hasChanges = displayName.trim() !== user?.displayName || selectedAvatarIndex !== user?.avatarIndex;

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: headerHeight + Spacing.xl,
            paddingBottom: tabBarHeight + Spacing.xl,
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      >
        {/* Avatar Selection */}
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Avatar</ThemedText>
          <View style={styles.avatarGrid}>
            {Array.from({ length: AVATAR_COUNT }, (_, i) => (
              <Pressable
                key={i}
                style={[
                  styles.avatarOption,
                  selectedAvatarIndex === i && {
                    borderWidth: 3,
                    borderColor: BrandColors.primary,
                  },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedAvatarIndex(i);
                }}
              >
                <Avatar index={i} size={60} />
                {selectedAvatarIndex === i && (
                  <View style={[styles.checkmark, { backgroundColor: BrandColors.primary }]}>
                    <Feather name="check" size={16} color="#FFFFFF" />
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        </View>

        {/* Display Name */}
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Display Name</ThemedText>
          <View style={[styles.inputContainer, { backgroundColor: theme.backgroundSecondary }]}>
            <TextInput
              style={[styles.input, { color: theme.text }]}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Enter display name"
              placeholderTextColor={theme.textSecondary}
              maxLength={30}
              autoCapitalize="words"
            />
          </View>
          <ThemedText style={[styles.hint, { color: theme.textSecondary }]}>
            This is how your name appears to other users
          </ThemedText>
        </View>

        {/* Save Button */}
        <Button
          title="Save Changes"
          onPress={handleSave}
          disabled={!hasChanges || updateProfileMutation.isPending}
          loading={updateProfileMutation.isPending}
          style={styles.saveButton}
        />
      </ScrollView>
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
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  avatarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
    justifyContent: "flex-start",
  },
  avatarOption: {
    position: "relative",
    borderRadius: BorderRadius.md,
    padding: Spacing.xs,
  },
  checkmark: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  inputContainer: {
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  input: {
    fontSize: 16,
    minHeight: 44,
  },
  hint: {
    fontSize: 12,
  },
  saveButton: {
    marginTop: Spacing.lg,
  },
});

