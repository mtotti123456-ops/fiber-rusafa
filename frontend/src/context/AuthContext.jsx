import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const AuthCtx = createContext(null);
const FLAG = "fiber_authed";

async function clearOfflineData() {
  localStorage.removeItem(FLAG);
  if ("caches" in window) await caches.delete("fiber-data-v1");
}

export function AuthProvider({ children }) {
  const [status, setStatus] = useState("loading");

  const check = useCallback(async () => {
    try {
      await api.get("/auth/me");
      localStorage.setItem(FLAG, "1");
      setStatus("in");
    } catch (e) {
      if (!e.response && localStorage.getItem(FLAG)) {
        setStatus("in");
        return;
      }
      await clearOfflineData();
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
    localStorage.setItem(FLAG, "1");
    setStatus("in");
  };

  const logout = async () => {
    await api.post("/auth/logout").catch(() => {});
    await clearOfflineData();
    setStatus("out");
  };

  return <AuthCtx.Provider value={{ status, login, logout }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
