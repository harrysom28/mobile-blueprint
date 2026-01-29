import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import BetsScreen from "@/screens/BetsScreen";
import BetSlipModal from "@/screens/BetSlipModal";
import BetDetailModal from "@/screens/BetDetailModal";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useTheme } from "@/hooks/useTheme";

export type BetSlipStackParamList = {
  Bets: undefined;
  BetSlip: { selections?: { match: any; selection: string; odds: number }[] };
  BetDetail: { betId: string };
};

const Stack = createNativeStackNavigator<BetSlipStackParamList>();

export default function BetSlipStackNavigator() {
  const screenOptions = useScreenOptions();
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<BetSlipStackParamList>>();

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

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Bets"
        component={BetsScreen}
        options={{
          headerTitle: "My Bets",
        }}
      />
      <Stack.Screen
        name="BetSlip"
        component={BetSlipModal}
        options={{
          headerTitle: "Place Bet",
          presentation: "modal",
          headerLeft: () => <CancelButton />,
        }}
      />
      <Stack.Screen
        name="BetDetail"
        component={BetDetailModal}
        options={{
          headerTitle: "Bet Details",
          presentation: "modal",
          headerLeft: () => <CancelButton />,
        }}
      />
    </Stack.Navigator>
  );
}

