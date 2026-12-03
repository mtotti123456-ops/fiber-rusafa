import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState("loading");

  const check = useCallback(async () => {
    try {
      await api.get("/auth/me");
      setStatus("in");
    } catch {
      setStatus("out");
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const onExpired = async () => {
      if (checking) return;
      setChecking(true);
      await new Promise((r) => setTimeout(r, 300));
      await check();
      setChecking(false);
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [check, checking]);

  const login = async (pin) => {
    await api.post("/auth/login", { pin });
    setStatus("in");
  };

  const logout = async () => {
    await api.post("/auth/logout").catch(() => {});
    setStatus("out");
  };

  return <AuthCtx.Provider value={{ status, login, logout }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
