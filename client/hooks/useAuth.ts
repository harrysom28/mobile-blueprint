import { useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import type { User } from "@shared/schema";

const AUTH_KEY = "@betfuse_user";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const stored = await AsyncStorage.getItem(AUTH_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const freshUser = await fetchUser(parsed.id);
        if (freshUser) {
          setUser(freshUser);
          await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(freshUser));
        } else {
          setUser(parsed);
        }
      }
    } catch (error) {
      console.error("Failed to load user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchUser = async (userId: string): Promise<User | null> => {
    try {
      const response = await fetch(new URL(`/api/users/${userId}`, getApiUrl()).toString());
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      console.error("Failed to fetch user:", error);
    }
    return null;
  };

  const login = useCallback(async (username: string): Promise<User | null> => {
    try {
      const response = await apiRequest("POST", "/api/auth/login", { username });
      const data = await response.json();
      if (data.user) {
        setUser(data.user);
        await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(data.user));
        return data.user;
      }
    } catch (error) {
      console.error("Login error:", error);
    }
    return null;
  }, []);

  const logout = useCallback(async () => {
    try {
      await AsyncStorage.removeItem(AUTH_KEY);
      setUser(null);
    } catch (error) {
      console.error("Logout error:", error);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (user?.id) {
      const freshUser = await fetchUser(user.id);
      if (freshUser) {
        setUser(freshUser);
        await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(freshUser));
      }
    }
  }, [user?.id]);

  const updateUser = useCallback((newUser: User | null) => {
    setUser(newUser);
    if (newUser) {
      AsyncStorage.setItem(AUTH_KEY, JSON.stringify(newUser));
    } else {
      AsyncStorage.removeItem(AUTH_KEY);
    }
  }, []);

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    login,
    logout,
    refreshUser,
    setUser: updateUser,
  };
}
