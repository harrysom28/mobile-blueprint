import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import LoginScreen from "@/screens/LoginScreen";
import BetSlipModal from "@/screens/BetSlipModal";
import WalletModal from "@/screens/WalletModal";
import CreatePoolModal from "@/screens/CreatePoolModal";
import PoolDetailModal from "@/screens/PoolDetailModal";
import MatchDetailModal from "@/screens/MatchDetailModal";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useAuthContext } from "@/contexts/AuthContext";
import { ActivityIndicator, View, StyleSheet, Pressable } from "react-native";
import { useTheme } from "@/hooks/useTheme";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { Pool, Match } from "@shared/schema";

export type RootStackParamList = {
  Main: { forPool?: boolean; screen?: string };
  Login: undefined;
  BetSlip: { selections?: { match: Match; selection: string; odds: number }[]; returnToPool?: boolean };
  Wallet: undefined;
  CreatePool: { selections?: { match: Match; selection: string; odds: number }[] };
  PoolDetail: { pool: Pool };
  MatchDetail: { match: Match; initialTab?: "Markets" | "Stats" };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions();
  const { isAuthenticated, isLoading } = useAuthContext();
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const CancelButton = () => (
    <HeaderButton
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        navigation.goBack();
      }}
      pressColor={theme.backgroundSecondary}
    >
      <Feather name="x" size={24} color={theme.text} />
    </HeaderButton>
  );

  if (isLoading) {
    return (
      <View style={[styles.loading, { backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.tabIconSelected} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      {!isAuthenticated ? (
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{ headerShown: false }}
        />
      ) : (
        <>
          <Stack.Screen
            name="Main"
            component={MainTabNavigator}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="BetSlip"
            component={BetSlipModal}
            options={{
              presentation: "modal",
              headerTitle: "Bet Slip",
              headerLeft: () => <CancelButton />,
            }}
          />
          <Stack.Screen
            name="Wallet"
            component={WalletModal}
            options={{
              presentation: "modal",
              headerTitle: "Wallet",
              headerLeft: () => <CancelButton />,
            }}
          />
          <Stack.Screen
            name="CreatePool"
            component={CreatePoolModal}
            options={{
              presentation: "modal",
              headerTitle: "Create Pool",
              headerLeft: () => <CancelButton />,
            }}
          />
          <Stack.Screen
            name="PoolDetail"
            component={PoolDetailModal}
            options={{
              presentation: "modal",
              headerTitle: "Pool Details",
              headerLeft: () => <CancelButton />,
            }}
          />
          <Stack.Screen
            name="MatchDetail"
            component={MatchDetailModal}
            options={{
              presentation: "modal",
              headerTitle: "Match Markets",
              headerLeft: () => <CancelButton />,
            }}
          />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
