import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  authApi,
  clearSession,
  gatewayApi,
  getAccessToken,
  getHomeRouteForRole,
  getRefreshToken,
  getStoredUser,
  isManagerRole,
  normalizeRole,
  saveSession,
  saveStoredUser,
  setAuthHandlers,
} from "../api/client";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(getAccessToken() || getRefreshToken())
  );
  const [servicesHealth, setServicesHealth] = useState({
    loading: false,
    gatewayTime: null,
    services: [],
    error: "",
  });

  const refreshHealth = useCallback(async () => {
    setServicesHealth((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await gatewayApi.servicesHealth();
      setServicesHealth({
        loading: false,
        gatewayTime: data?.gatewayTime || null,
        services: Array.isArray(data?.services) ? data.services : [],
        error: "",
      });
      return data;
    } catch (err) {
      setServicesHealth((prev) => ({
        ...prev,
        loading: false,
        error: err.message || "Failed to poll services health",
      }));
      return null;
    }
  }, []);

  useEffect(() => {
    setAuthHandlers({
      onUnauthorized: () => {
        setUser(null);
      },
      onSessionRefreshed: (refreshedUser) => {
        setUser(refreshedUser);
      },
    });
    return () => setAuthHandlers({});
  }, []);

  useEffect(() => {
    let active = true;
    const hasToken = Boolean(getAccessToken() || getRefreshToken());
    if (!hasToken) {
      setAuthLoading(false);
      return undefined;
    }

    (async () => {
      try {
        const me = await authApi.me();
        if (!active) return;
        saveStoredUser(me);
        setUser(me);
      } catch {
        if (!active) return;
        clearSession();
        setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const isAuthenticated = Boolean(user && getAccessToken());

  const login = useCallback(async (email, password, role) => {
    const res = await authApi.login(email.trim(), password, role);
    saveSession(res);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload) => {
    const reg = await authApi.register(payload);
    if (reg?.accessToken || reg?.access_token) {
      saveSession(reg);
      setUser(reg.user);
      return reg.user;
    }
    const logged = await authApi.login(payload.email.trim(), payload.password, payload.role);
    saveSession(logged);
    setUser(logged.user);
    return logged.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Ignore network errors during client-side sign out
    } finally {
      clearSession();
      setUser(null);
    }
  }, []);

  const role = normalizeRole(user?.role);
  const isManager = isManagerRole(role);
  const homeRoute = getHomeRouteForRole(role);

  return (
    <AppContext.Provider
      value={{
        user,
        role,
        isManager,
        isAuthenticated,
        authLoading,
        homeRoute,
        login,
        register,
        logout,
        servicesHealth,
        refreshHealth,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
