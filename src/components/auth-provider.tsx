"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  api,
  clearAuthToken,
  getAuthTokenSnapshot,
  setAuthToken,
  subscribeAuthToken,
} from "@/lib/api";
import type { Credentials, User } from "@/lib/types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (input: Credentials) => Promise<User>;
  logout: () => void;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<User | null>;
}

const AUTH_ME_KEY = ["auth", "me"] as const;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const token = useSyncExternalStore(subscribeAuthToken, getAuthTokenSnapshot, () => null);

  const meQuery = useQuery({
    queryKey: AUTH_ME_KEY,
    queryFn: () => api.auth.me(),
    enabled: Boolean(token),
    retry: false,
    staleTime: 60_000,
  });

  const user = token ? (meQuery.data ?? null) : null;

  let status: AuthStatus;
  if (!token) {
    status = "unauthenticated";
  } else if (user) {
    status = "authenticated";
  } else if (meQuery.isError && !meQuery.isFetching) {
    status = "unauthenticated";
  } else {
    status = "loading";
  }

  const login = useCallback(
    async (input: Credentials): Promise<User> => {
      const result = await api.auth.login(input);
      setAuthToken(result.token);
      queryClient.setQueryData(AUTH_ME_KEY, result.user);
      return result.user;
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    clearAuthToken();
    queryClient.clear();
  }, [queryClient]);

  const updateUser = useCallback(
    (nextUser: User) => {
      queryClient.setQueryData(AUTH_ME_KEY, nextUser);
    },
    [queryClient],
  );

  const refreshUser = useCallback(async (): Promise<User | null> => {
    const result = await meQuery.refetch();
    return result.data ?? null;
  }, [meQuery]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, logout, updateUser, refreshUser }),
    [status, user, login, logout, updateUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return context;
}
