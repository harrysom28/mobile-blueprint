import React, { useState } from "react";
import { View, StyleSheet, TextInput, ActivityIndicator, Image, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Button } from "@/components/Button";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";

export default function LoginScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { login } = useAuthContext();
  const [username, setUsername] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!username.trim()) {
      setError("Please enter a username");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      await apiRequest("POST", "/api/seed", {});
    } catch (e) {
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const user = await login(username.trim().toLowerCase());
      if (!user) {
        setError("Failed to login. Please try again.");
      }
    } catch (e) {
      setError("Failed to login. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.xl * 2, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={styles.logoContainer}>
          <Image
            source={require("../../assets/images/icon.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <ThemedText style={styles.appName}>BetFuse</ThemedText>
          <ThemedText style={[styles.tagline, { color: theme.textSecondary }]}>
            Social Sports Betting
          </ThemedText>
        </View>

        <View style={styles.formContainer}>
          <ThemedText style={styles.label}>Username</ThemedText>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.backgroundSecondary,
                color: theme.text,
                borderColor: theme.border,
              },
            ]}
            value={username}
            onChangeText={setUsername}
            placeholder="Enter your username"
            placeholderTextColor={theme.textDisabled}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isLoading}
          />

          {error ? (
            <ThemedText style={[styles.error, { color: BrandColors.error }]}>
              {error}
            </ThemedText>
          ) : null}

          <Button
            onPress={handleLogin}
            disabled={isLoading}
            style={[styles.loginButton, { backgroundColor: BrandColors.primary }]}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              "Continue"
            )}
          </Button>

          <ThemedText style={[styles.disclaimer, { color: theme.textSecondary }]}>
            By continuing, you agree to our Terms of Service and Privacy Policy
          </ThemedText>
        </View>

        <View style={styles.demoHint}>
          <ThemedText style={[styles.hintText, { color: theme.textSecondary }]}>
            Try: proBettor, luckyStar, or any username
          </ThemedText>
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
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    justifyContent: "center",
  },
  logoContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl * 2,
  },
  logo: {
    width: 100,
    height: 100,
    marginBottom: Spacing.lg,
  },
  appName: {
    fontSize: 32,
    fontWeight: "700",
  },
  tagline: {
    fontSize: 16,
    marginTop: Spacing.xs,
  },
  formContainer: {
    width: "100%",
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
    marginBottom: Spacing.lg,
  },
  error: {
    fontSize: 14,
    marginBottom: Spacing.md,
  },
  loginButton: {
    marginTop: Spacing.sm,
  },
  disclaimer: {
    fontSize: 12,
    textAlign: "center",
    marginTop: Spacing.lg,
  },
  demoHint: {
    marginTop: Spacing.xl * 2,
    alignItems: "center",
  },
  hintText: {
    fontSize: 13,
    fontStyle: "italic",
  },
});
