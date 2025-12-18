import React from "react";
import { View, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";

const AVATAR_COLORS = [
  ["#10B981", "#059669"],
  ["#3B82F6", "#2563EB"],
  ["#F59E0B", "#D97706"],
  ["#EF4444", "#DC2626"],
  ["#8B5CF6", "#7C3AED"],
  ["#EC4899", "#DB2777"],
];

interface AvatarProps {
  index?: number;
  size?: number;
}

export function Avatar({ index = 0, size = 48 }: AvatarProps) {
  const colors = AVATAR_COLORS[index % AVATAR_COLORS.length];

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors[0],
        },
      ]}
    >
      <Feather name="user" size={size * 0.5} color="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: "center",
    alignItems: "center",
  },
});
