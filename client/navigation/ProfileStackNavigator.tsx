import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ProfileScreen from "@/screens/ProfileScreen";
import LeaderboardScreen from "@/screens/LeaderboardScreen";
import FollowersListScreen from "@/screens/FollowersListScreen";
import FollowingListScreen from "@/screens/FollowingListScreen";
import EditProfileScreen from "@/screens/EditProfileScreen";
import NotificationsScreen from "@/screens/NotificationsScreen";
import PrivacySecurityScreen from "@/screens/PrivacySecurityScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import { useTheme } from "@/hooks/useTheme";

export type ProfileStackParamList = {
  Profile: undefined;
  Leaderboard: undefined;
  FollowersList: { userId: string };
  FollowingList: { userId: string };
  EditProfile: undefined;
  Notifications: undefined;
  PrivacySecurity: undefined;
};

const Stack = createNativeStackNavigator<ProfileStackParamList>();

export default function ProfileStackNavigator() {
  const screenOptions = useScreenOptions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme } = useTheme();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          headerTitle: "Profile",
          headerRight: () => (
            <HeaderButton
              onPress={() => navigation.navigate("Wallet")}
              pressColor={theme.backgroundSecondary}
            >
              <Feather name="credit-card" size={22} color={theme.text} />
            </HeaderButton>
          ),
        }}
      />
      <Stack.Screen
        name="Leaderboard"
        component={LeaderboardScreen}
        options={{
          headerTitle: "Ranks",
        }}
      />
      <Stack.Screen
        name="FollowersList"
        component={FollowersListScreen}
        options={{
          headerTitle: "Followers",
        }}
      />
      <Stack.Screen
        name="FollowingList"
        component={FollowingListScreen}
        options={{
          headerTitle: "Following",
        }}
      />
      <Stack.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{
          headerTitle: "Edit Profile",
        }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          headerTitle: "Notifications",
        }}
      />
      <Stack.Screen
        name="PrivacySecurity"
        component={PrivacySecurityScreen}
        options={{
          headerTitle: "Privacy & Security",
        }}
      />
    </Stack.Navigator>
  );
}
