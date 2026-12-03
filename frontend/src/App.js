import "@/App.css";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import LoginPage from "@/pages/LoginPage";
import MapPage from "@/pages/MapPage";
import CabinetPage from "@/pages/CabinetPage";
import AdminPage from "@/pages/AdminPage";
import { SplashScreen } from "@/components/SplashScreen";

function Gate() {
  const { status, isAdmin } = useAuth();
  if (status === "loading") {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-slate-500" data-testid="app-loading">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }
  return (
    <Routes>
      <Route path="/" element={<MapPage />} />
      <Route path="/cabinet/:cabId" element={<CabinetPage />} />
      <Route path="/login" element={isAdmin ? <Navigate to="/admin" replace /> : <LoginPage />} />
      <Route path="/admin" element={isAdmin ? <AdminPage /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <div dir="rtl" className="min-h-[100dvh]">
      <BrowserRouter>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </BrowserRouter>
      <Toaster position="top-center" dir="rtl" richColors theme="dark" />
      <SplashScreen />
    </div>
  );
}
