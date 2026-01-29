import React, { useRef } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Pressable, View, StyleSheet } from "react-native";
import HomeScreen from "@/screens/HomeScreen";
import SearchScreen from "@/screens/SearchScreen";
import { HeaderTitle } from "@/components/HeaderTitle";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import * as Haptics from "expo-haptics";

export type HomeStackParamList = {
  Home: undefined;
  Search: undefined;
};

const Stack = createNativeStackNavigator<HomeStackParamList>();

export default function HomeStackNavigator() {
  const screenOptions = useScreenOptions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme } = useTheme();
  const openAZFilterRef = useRef<(() => void) | null>(null);

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Home"
        options={{
          headerTitle: () => <HeaderTitle title="BetFuse" />,
          headerLeft: () => (
            <View style={styles.headerLeftContainer}>
              <Pressable
                style={({ pressed }) => [
                  styles.azButton,
                  {
                    backgroundColor: pressed ? BrandColors.primaryDark : BrandColors.primary,
                    borderColor: pressed ? BrandColors.primaryDark : BrandColors.primaryDark,
                    marginLeft: Spacing.md,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (openAZFilterRef.current) {
                    openAZFilterRef.current();
                  }
                }}
              >
                <ThemedText style={styles.azButtonText}>A-Z</ThemedText>
              </Pressable>
            </View>
          ),
          headerRight: () => (
            <View style={styles.headerRightContainer}>
              <HeaderButton
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  navigation.navigate("Search");
                }}
                pressColor={theme.backgroundSecondary}
              >
                <Feather name="search" size={22} color={theme.text} />
              </HeaderButton>
            <HeaderButton
              onPress={() => navigation.navigate("Wallet")}
              pressColor={theme.backgroundSecondary}
            >
              <Feather name="credit-card" size={22} color={theme.text} />
            </HeaderButton>
            </View>
          ),
        }}
      >
        {(props) => <HomeScreen {...props} openAZFilterRef={openAZFilterRef} />}
      </Stack.Screen>
      <Stack.Screen
        name="Search"
        component={SearchScreen}
        options={{
          headerTitle: "Search",
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerLeftContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerRightContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  azButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    minWidth: 44,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: BrandColors.primaryDark,
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  azButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.8,
  },
});
