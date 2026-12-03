import { Link, useLocation } from "react-router-dom";
import { LogOut, Map, Settings, Network } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const NAV = [
  { to: "/", label: "الخريطة", icon: Map, id: "map" },
  { to: "/admin", label: "الادارة", icon: Settings, id: "admin" },
];

export function AppHeader() {
  const { logout } = useAuth();
  const { pathname } = useLocation();
  return (
    <header className="h-14 shrink-0 bg-[#0c2a43] text-white flex items-center gap-2 px-3 z-[1100]" data-testid="app-header">
      <div className="flex items-center gap-2 min-w-0 me-auto">
        <span className="w-9 h-9 rounded-lg bg-[#dc2626] flex items-center justify-center shrink-0"><Network className="w-5 h-5" /></span>
        <div className="leading-tight min-w-0">
          <div className="font-bold text-sm sm:text-base truncate">كابينات الرصافة</div>
          <div className="text-[11px] text-sky-200 truncate">شبكة الالياف الضوئية - بغداد</div>
        </div>
      </div>
      {NAV.map(({ to, label, icon: Icon, id }) => (
        <Link key={to} to={to} data-testid={`nav-${id}-link`}
          className={`h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-semibold transition-colors ${
            pathname === to ? "bg-white/15" : "hover:bg-white/10"
          }`}>
          <Icon className="w-4 h-4" /><span className="hidden sm:inline">{label}</span>
        </Link>
      ))}
      <button onClick={logout} data-testid="logout-btn"
        className="h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-semibold bg-white/10 hover:bg-red-600 transition-colors">
        <LogOut className="w-4 h-4" /><span className="hidden sm:inline">خروج</span>
      </button>
    </header>
  );
}
