import { Link, useLocation } from "react-router-dom";
import { LogOut, Map, Settings, Network, ShieldCheck, KeyRound } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const linkCls = (active) =>
  `h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-semibold transition-colors ${active ? "bg-white/15" : "hover:bg-white/10"}`;

export function AdminBanner() {
  const { logout } = useAuth();
  return (
    <div className="shrink-0 bg-black text-neon border-b border-neon/50 px-3 py-1.5 flex items-center gap-2 z-[1100]" data-testid="admin-mode-banner">
      <ShieldCheck className="w-4 h-4 shrink-0" />
      <span className="text-sm font-bold">انت الآن بوضع المدير</span>
      <button onClick={logout} data-testid="admin-logout-btn"
        className="ms-auto h-9 px-3 rounded-lg bg-neon text-black text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform">
        <LogOut className="w-4 h-4" /> خروج من وضع المدير
      </button>
    </div>
  );
}

export function AppHeader() {
  const { isAdmin } = useAuth();
  const { pathname } = useLocation();
  return (
    <>
      <header className="h-14 shrink-0 bg-[#0c2a43] text-white flex items-center gap-2 px-3 z-[1100]" data-testid="app-header">
        <Link to="/" className="flex items-center gap-2 min-w-0 me-auto" data-testid="brand-link">
          <span className="w-9 h-9 rounded-lg bg-[#dc2626] flex items-center justify-center shrink-0"><Network className="w-5 h-5" /></span>
          <div className="leading-tight min-w-0">
            <div className="font-bold text-sm sm:text-base truncate">كابينات الرصافة</div>
            <div className="text-[11px] text-sky-200 truncate">شبكة الالياف الضوئية - بغداد</div>
          </div>
        </Link>
        <Link to="/" data-testid="nav-map-link" className={linkCls(pathname === "/")}>
          <Map className="w-4 h-4" /><span className="hidden sm:inline">الخريطة</span>
        </Link>
        {isAdmin ? (
          <Link to="/admin" data-testid="nav-admin-link" className={linkCls(pathname === "/admin")}>
            <Settings className="w-4 h-4" /><span className="hidden sm:inline">الادارة</span>
          </Link>
        ) : (
          <Link to="/login" data-testid="admin-login-link"
            className="h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-semibold bg-white/10 hover:bg-white/20 transition-colors">
            <KeyRound className="w-4 h-4" /> دخول المدير
          </Link>
        )}
      </header>
      {isAdmin && <AdminBanner />}
    </>
  );
}
