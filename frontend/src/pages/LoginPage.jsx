import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock, Delete, Loader2, ShieldCheck, ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/lib/api";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"];

function useCountdown() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (secs <= 0) return;
    const t = setInterval(() => setSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [secs > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return [secs, setSecs];
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lock, setLock] = useCountdown();

  const submit = async (e) => {
    e?.preventDefault();
    if (!pin || busy || lock > 0) return;
    setBusy(true);
    setError("");
    try {
      await login(pin);
      navigate("/admin", { replace: true });
    } catch (err) {
      const d = err?.response?.data?.detail;
      if (err?.response?.status === 429 && d?.retry_after) setLock(d.retry_after);
      setError(d?.remaining != null ? `${errMsg(err)} - متبقي ${d.remaining} محاولات` : errMsg(err));
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  const press = (k) => {
    if (k === "del") setPin((p) => p.slice(0, -1));
    else if (k === "ok") submit();
    else setPin((p) => (p.length < 32 ? p + k : p));
  };

  const mm = String(Math.floor(lock / 60)).padStart(2, "0");
  const ss = String(lock % 60).padStart(2, "0");

  return (
    <div className="min-h-[100dvh] bg-[#0c2a43] flex items-center justify-center p-4" data-testid="login-page">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 space-y-5 rise-in">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-[#dc2626] text-white mx-auto flex items-center justify-center"><Lock className="w-8 h-8" /></div>
          <h1 className="text-2xl font-bold text-slate-900">دخول المدير</h1>
          <p className="text-sm text-slate-500">ادخل رمز المدير للتحكم بالبيانات</p>
        </div>
        <input type="password" inputMode="numeric" autoComplete="current-password" value={pin}
          onChange={(e) => setPin(e.target.value)} disabled={lock > 0} placeholder="الرمز السري"
          className="w-full h-14 text-center text-2xl tracking-[0.4em] rounded-xl border-2 border-slate-200 focus:border-sky-600 outline-none disabled:bg-slate-100"
          data-testid="pin-input" dir="ltr" />
        {error && <div className="text-sm font-semibold text-red-700 bg-red-50 rounded-lg p-3 text-center" data-testid="login-error">{error}</div>}
        {lock > 0 && <div className="text-center text-sm font-bold text-red-800" data-testid="lock-countdown">الدخول مقفل - حاول بعد {mm}:{ss}</div>}
        <div className="grid grid-cols-3 gap-2" dir="ltr">
          {KEYS.map((k) => (
            <button type="button" key={k} onClick={() => press(k)} disabled={lock > 0 || busy} data-testid={`keypad-${k}`}
              className={`h-14 rounded-xl text-xl font-bold transition-[transform,background-color] active:scale-95 disabled:opacity-50 ${
                k === "ok" ? "bg-[#0369a1] text-white hover:bg-[#075985]" : "bg-slate-100 text-slate-900 hover:bg-slate-200"
              }`}>
              {k === "del" ? <Delete className="w-6 h-6 mx-auto" /> : k === "ok" ? "دخول" : k}
            </button>
          ))}
        </div>
        <button type="submit" disabled={!pin || busy || lock > 0} data-testid="login-submit-btn"
          className="w-full h-14 rounded-xl bg-[#0369a1] text-white text-lg font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-transform">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />} تسجيل الدخول
        </button>
        <Link to="/" data-testid="login-back-to-map-link"
          className="w-full h-12 rounded-xl border border-slate-200 text-slate-700 font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50">
          <ArrowRight className="w-4 h-4" /> رجوع للخريطة
        </Link>
      </form>
    </div>
  );
}
