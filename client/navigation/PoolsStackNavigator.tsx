import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import PoolsScreen from "@/screens/PoolsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type PoolsStackParamList = {
  Pools: undefined;
};

const Stack = createNativeStackNavigator<PoolsStackParamList>();

export default function PoolsStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Pools"
        component={PoolsScreen}
        options={{
          headerTitle: "Community Pools",
        }}
      />
    </Stack.Navigator>
  );
}
