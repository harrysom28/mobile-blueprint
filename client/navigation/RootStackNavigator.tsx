import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import LoginScreen from "@/screens/LoginScreen";
import BetSlipModal from "@/screens/BetSlipModal";
import WalletModal from "@/screens/WalletModal";
import CreatePoolModal from "@/screens/CreatePoolModal";
import PoolDetailModal from "@/screens/PoolDetailModal";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useAuthContext } from "@/contexts/AuthContext";
import { ActivityIndicator, View, StyleSheet } from "react-native";
import { useTheme } from "@/hooks/useTheme";
import type { Pool, Match } from "@shared/schema";

export type RootStackParamList = {
  Main: undefined;
  Login: undefined;
  BetSlip: { selections?: { match: Match; selection: string; odds: number }[] };
  Wallet: undefined;
  CreatePool: undefined;
  PoolDetail: { pool: Pool };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions();
  const { isAuthenticated, isLoading } = useAuthContext();
  const { theme } = useTheme();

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
            }}
          />
          <Stack.Screen
            name="Wallet"
            component={WalletModal}
            options={{
              presentation: "modal",
              headerTitle: "Wallet",
            }}
          />
          <Stack.Screen
            name="CreatePool"
            component={CreatePoolModal}
            options={{
              presentation: "modal",
              headerTitle: "Create Pool",
            }}
          />
          <Stack.Screen
            name="PoolDetail"
            component={PoolDetailModal}
            options={{
              presentation: "modal",
              headerTitle: "Pool Details",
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
