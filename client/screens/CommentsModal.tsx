import React, { useState } from "react";
import {
  View,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/hooks/useTheme";
import { useAuthContext } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, BrandColors } from "@/constants/theme";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import type { Comment, User } from "@shared/schema";
import type { FeedStackParamList } from "@/navigation/FeedStackNavigator";

type CommentWithUser = Comment & { user: User };

type CommentsRouteProp = RouteProp<FeedStackParamList, "Comments">;

export default function CommentsModal() {
  const route = useRoute<CommentsRouteProp>();
  const navigation = useNavigation<NativeStackNavigationProp<FeedStackParamList>>();
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState("");

  const { postId } = route.params;

  const { data: comments = [], isLoading, refetch, isRefetching } = useQuery<CommentWithUser[]>({
    queryKey: ["/api/posts", postId, "comments"],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/posts/${postId}/comments`);
      if (!response.ok) throw new Error("Failed to fetch comments");
      return await response.json();
    },
  });

  const createCommentMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!user?.id) throw new Error("User not authenticated");
      const response = await apiRequest("POST", `/api/posts/${postId}/comments`, {
        userId: user.id,
        content,
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create comment");
      }
      return await response.json();
    },
    onSuccess: () => {
      setCommentText("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Refetch comments
      queryClient.invalidateQueries({ queryKey: ["/api/posts", postId, "comments"] });
      // Update feed post comment count
      queryClient.invalidateQueries({ queryKey: ["/api/feed"] });
    },
    onError: (error: Error) => {
      console.error("Create comment error:", error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    },
  });

  const handleSubmit = () => {
    const trimmed = commentText.trim();
    if (!trimmed || !user?.id) return;
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    createCommentMutation.mutate(trimmed);
  };

  const renderComment = ({ item: comment }: { item: CommentWithUser }) => (
    <Card style={styles.commentCard} elevation={0}>
      <View style={styles.commentHeader}>
        <Avatar index={comment.user.avatarIndex} size={32} />
        <View style={styles.commentUserInfo}>
          <ThemedText style={styles.commentUserName}>{comment.user.displayName}</ThemedText>
          <ThemedText style={[styles.commentTime, { color: theme.textSecondary }]}>
            {new Date(comment.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </ThemedText>
        </View>
      </View>
      <ThemedText style={styles.commentContent}>{comment.content}</ThemedText>
    </Card>
  );

  const styles = StyleSheet.create({
    container: {
      flex: 1,
    },
    listContent: {
      padding: Spacing.md,
      paddingTop: Spacing.lg,
      paddingBottom: Spacing.xl,
    },
    commentCard: {
      marginBottom: Spacing.md,
      padding: Spacing.md,
    },
    commentHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: Spacing.sm,
    },
    commentUserInfo: {
      marginLeft: Spacing.sm,
      flex: 1,
    },
    commentUserName: {
      fontSize: 14,
      fontWeight: "600",
      marginBottom: 2,
    },
    commentTime: {
      fontSize: 12,
    },
    commentContent: {
      fontSize: 14,
      lineHeight: 20,
      marginTop: Spacing.xs,
    },
    inputContainer: {
      flexDirection: "row",
      alignItems: "center",
      padding: Spacing.md,
      paddingBottom: Spacing.md + insets.bottom,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.backgroundDefault,
    },
    input: {
      flex: 1,
      backgroundColor: theme.backgroundSecondary,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      fontSize: 14,
      color: theme.text,
      marginRight: Spacing.sm,
      maxHeight: 100,
    },
    sendButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: BrandColors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    sendButtonDisabled: {
      backgroundColor: theme.backgroundSecondary,
      opacity: 0.5,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: Spacing.xl,
    },
    emptyText: {
      fontSize: 16,
      textAlign: "center",
      marginTop: Spacing.md,
    },
  });

  return (
    <ThemedView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={headerHeight}
      >
        {isLoading && comments.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={BrandColors.primary} />
          </View>
        ) : comments.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="message-circle" size={48} color={theme.textSecondary} />
            <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
              No comments yet. Be the first to comment!
            </ThemedText>
          </View>
        ) : (
          <FlatList
            data={comments}
            renderItem={renderComment}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.listContent,
              { paddingTop: headerHeight + Spacing.md }
            ]}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={refetch}
                tintColor={BrandColors.primary}
              />
            }
          />
        )}

        <View style={styles.inputContainer}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Write a comment..."
            placeholderTextColor={theme.textSecondary}
            value={commentText}
            onChangeText={setCommentText}
            multiline
            maxLength={500}
            editable={!!user?.id && !createCommentMutation.isPending}
          />
          <Pressable
            style={[
              styles.sendButton,
              (!commentText.trim() || !user?.id || createCommentMutation.isPending) &&
                styles.sendButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!commentText.trim() || !user?.id || createCommentMutation.isPending}
          >
            {createCommentMutation.isPending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Feather name="send" size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

