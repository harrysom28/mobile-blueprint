import React, { useState } from "react";
import { View, StyleSheet, ScrollView, Switch, Pressable, Alert } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";

export default function PrivacySecurityScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuthContext();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // Privacy settings
  const [profileVisibility, setProfileVisibility] = useState<"public" | "private">("public");
  const [showBalance, setShowBalance] = useState(true);
  const [allowFollowRequests, setAllowFollowRequests] = useState(true);
  const [showBettingActivity, setShowBettingActivity] = useState(true);

  // Security settings
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [loginAlerts, setLoginAlerts] = useState(true);

  const handleSaveSettings = async () => {
    if (!user?.id) return;
    
    try {
      const response = await apiRequest("PUT", `/api/users/${user.id}/settings`, {
        profileVisibility,
        showBalance,
        allowFollowRequests,
        showBettingActivity,
        twoFactorEnabled,
        loginAlerts,
      });
      
      if (response.ok) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Settings Saved", "Your privacy and security settings have been updated.");
      } else {
        throw new Error("Failed to save settings");
      }
    } catch (error) {
      console.error("Save settings error:", error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", "Failed to save settings. Please try again.");
    }
  };

  const handleChangePassword = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert("Change Password", "Password change functionality will be available soon.");
    // TODO: Implement password change
  };

  const handleDeleteAccount = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Alert.alert(
      "Delete Account",
      "Are you sure you want to delete your account? This action cannot be undone. All your data, bets, pools, and posts will be permanently deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (!user?.id) return;
            
            // Double confirmation
            Alert.alert(
              "Final Confirmation",
              "This is your last chance. Are you absolutely sure you want to delete your account?",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Yes, Delete",
                  style: "destructive",
                  onPress: async () => {
                    try {
                      const response = await apiRequest("DELETE", `/api/users/${user.id}`);
                      if (response.ok) {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        Alert.alert(
                          "Account Deleted",
                          "Your account has been permanently deleted.",
                          [
                            {
                              text: "OK",
                              onPress: async () => {
                                await logout();
                                navigation.navigate("Login");
                              },
                            },
                          ]
                        );
                      } else {
                        throw new Error("Failed to delete account");
                      }
                    } catch (error) {
                      console.error("Delete account error:", error);
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                      Alert.alert("Error", "Failed to delete account. Please try again.");
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const SettingRow = ({
    title,
    description,
    value,
    onValueChange,
    type = "switch",
  }: {
    title: string;
    description?: string;
    value: boolean;
    onValueChange: (value: boolean) => void;
    type?: "switch" | "button";
  }) => (
    <View style={styles.settingRow}>
      <View style={styles.settingInfo}>
        <ThemedText style={styles.settingTitle}>{title}</ThemedText>
        {description && (
          <ThemedText style={[styles.settingDescription, { color: theme.textSecondary }]}>
            {description}
          </ThemedText>
        )}
      </View>
      {type === "switch" ? (
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: theme.backgroundSecondary, true: BrandColors.primary }}
          thumbColor="#FFFFFF"
        />
      ) : (
        <Pressable onPress={() => onValueChange(!value)}>
          <Feather name="chevron-right" size={20} color={theme.textSecondary} />
        </Pressable>
      )}
    </View>
  );

  const styles = StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: Spacing.xl,
    },
    section: {
      marginBottom: Spacing.xl,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "600",
      marginBottom: Spacing.md,
    },
    sectionCard: {
      padding: 0,
      overflow: "hidden",
    },
    settingRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: Spacing.lg,
    },
    settingInfo: {
      flex: 1,
      marginRight: Spacing.md,
    },
    settingTitle: {
      fontSize: 16,
      fontWeight: "500",
      marginBottom: 2,
    },
    settingDescription: {
      fontSize: 13,
      marginTop: 2,
      lineHeight: 18,
    },
    divider: {
      height: 1,
      marginLeft: Spacing.lg,
    },
    dangerSection: {
      marginTop: Spacing.xl,
      marginBottom: Spacing.xl,
    },
    dangerButton: {
      marginTop: Spacing.md,
    },
    deleteButtonRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: Spacing.lg,
      borderRadius: BorderRadius.sm,
    },
    deleteButtonContent: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
      gap: Spacing.md,
    },
  });

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: headerHeight + Spacing.lg,
            paddingBottom: tabBarHeight + Spacing.xl + Spacing.xl, // Extra padding to ensure delete button is visible
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Privacy</ThemedText>
          <Card elevation={1} style={styles.sectionCard}>
            <SettingRow
              title="Profile Visibility"
              description="Make your profile visible to everyone or only followers"
              value={profileVisibility === "public"}
              onValueChange={(val) => setProfileVisibility(val ? "public" : "private")}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <SettingRow
              title="Show Balance"
              description="Display your wallet balance on your profile"
              value={showBalance}
              onValueChange={setShowBalance}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <SettingRow
              title="Allow Follow Requests"
              description="Let others request to follow you"
              value={allowFollowRequests}
              onValueChange={setAllowFollowRequests}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <SettingRow
              title="Show Betting Activity"
              description="Display your betting activity on your profile"
              value={showBettingActivity}
              onValueChange={setShowBettingActivity}
            />
          </Card>
        </View>

        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Security</ThemedText>
          <Card elevation={1} style={styles.sectionCard}>
            <SettingRow
              title="Two-Factor Authentication"
              description="Add an extra layer of security to your account"
              value={twoFactorEnabled}
              onValueChange={setTwoFactorEnabled}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <SettingRow
              title="Login Alerts"
              description="Get notified when someone logs into your account"
              value={loginAlerts}
              onValueChange={setLoginAlerts}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Pressable style={styles.settingRow} onPress={handleChangePassword}>
              <View style={styles.settingInfo}>
                <ThemedText style={styles.settingTitle}>Change Password</ThemedText>
                <ThemedText style={[styles.settingDescription, { color: theme.textSecondary }]}>
                  Update your account password
                </ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={theme.textSecondary} />
            </Pressable>
          </Card>
        </View>

        <View style={styles.section}>
          <Button
            onPress={handleSaveSettings}
            style={{ backgroundColor: BrandColors.primary }}
          >
            Save Settings
          </Button>
        </View>

        <View style={styles.dangerSection}>
          <ThemedText style={[styles.sectionTitle, { color: BrandColors.error }]}>
            Danger Zone
          </ThemedText>
          <Card elevation={1} style={[styles.sectionCard, { borderWidth: 1, borderColor: BrandColors.error + "30" }]}>
            <Pressable 
              style={({ pressed }) => [
                styles.deleteButtonRow,
                pressed && { opacity: 0.7, backgroundColor: BrandColors.error + "10" }
              ]} 
              onPress={handleDeleteAccount}
            >
              <View style={styles.deleteButtonContent}>
                <Feather name="trash-2" size={20} color={BrandColors.error} />
                <View style={styles.settingInfo}>
                  <ThemedText style={[styles.settingTitle, { color: BrandColors.error }]}>
                    Delete Account
                  </ThemedText>
                  <ThemedText style={[styles.settingDescription, { color: theme.textSecondary }]}>
                    Permanently delete your account and all associated data
                  </ThemedText>
                </View>
              </View>
              <Feather name="chevron-right" size={20} color={BrandColors.error} />
            </Pressable>
          </Card>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

