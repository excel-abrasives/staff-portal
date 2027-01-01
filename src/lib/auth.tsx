import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiErrorMessage,
  apiGet,
  apiPost,
  ApiError,
  setPasswordChangeRequiredHandler,
  setUnauthorizedHandler,
} from "./api";
import type { Session } from "./types";

interface AuthContextValue {
  session: Session | null;
  user: Session["user"] | null;
  permissions: string[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  retry: () => void;
  login: (identifier: string, password: string) => Promise<Session>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  hasPermission: (flag: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchSession(signal?: AbortSignal): Promise<Session | null> {
  try {
    return await apiGet<Session>("/auth/me", signal);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const query = useQuery<Session | null>({
    queryKey: ["me"],
    queryFn: ({ signal }) => fetchSession(signal),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      queryClient.setQueryData(["me"], null);
    });
    setPasswordChangeRequiredHandler(() => {
      queryClient.setQueryData<Session | null>(["me"], (previous) =>
        previous ? { ...previous, user: { ...previous.user, mustChangePassword: true } } : previous,
      );
    });
    return () => {
      setUnauthorizedHandler(null);
      setPasswordChangeRequiredHandler(null);
    };
  }, [queryClient]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      await apiPost<Session>("/auth/login", { identifier, password });
      const me = await apiGet<Session>("/auth/me");
      queryClient.setQueryData(["me"], me);
      return me;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost("/auth/logout");
    } catch (err) {
      // If the session was already gone, still clear local state.
      if (!(err instanceof ApiError && err.status === 401)) throw err;
    }
    // Keep the ["me"] query instance alive so the mounted observer sees the logout.
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    queryClient.setQueryData(["me"], null);
  }, [queryClient]);

  const refresh = useCallback(async () => {
    const me = await fetchSession();
    queryClient.setQueryData(["me"], me);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => {
    const session = query.data ?? null;
    const permissions = session?.permissions ?? [];
    return {
      session,
      user: session?.user ?? null,
      permissions,
      isLoading: query.isPending,
      isError: query.isError,
      errorMessage: query.isError ? apiErrorMessage(query.error) : null,
      retry: () => {
        void query.refetch();
      },
      login,
      logout,
      refresh,
      hasPermission: (flag: string) => permissions.includes(flag),
    };
  }, [query, login, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
