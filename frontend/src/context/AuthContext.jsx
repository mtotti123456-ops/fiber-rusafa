import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState("loading");
  const checking = useRef(false);

  const check = useCallback(async () => {
    try {
      await api.get("/auth/me");
      setStatus("admin");
    } catch {
      setStatus("visitor");
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  useEffect(() => {
    const onExpired = async () => {
      if (checking.current) return;
      checking.current = true;
      await new Promise((r) => setTimeout(r, 300));
      await check();
      checking.current = false;
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [check]);

  const login = async (pin) => {
    await api.post("/auth/login", { pin });
    setStatus("admin");
  };

  const logout = async () => {
    await api.post("/auth/logout").catch(() => {});
    setStatus("visitor");
  };

  return <AuthCtx.Provider value={{ status, isAdmin: status === "admin", login, logout }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
