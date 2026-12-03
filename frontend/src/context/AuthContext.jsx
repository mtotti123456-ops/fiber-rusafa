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

  useEffect(() => {
    const onExpired = () => setStatus("out");
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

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
