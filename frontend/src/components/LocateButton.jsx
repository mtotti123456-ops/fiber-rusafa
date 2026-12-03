import { useState } from "react";
import { toast } from "sonner";
import { LocateFixed, Loader2, X } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { fmtDistance } from "@/lib/offline";
import { NavButtons } from "@/components/NavButtons";

const GEO_ERRORS = { 1: "تم رفض صلاحية الموقع، فعّلها من اعدادات المتصفح", 2: "تعذر تحديد الموقع", 3: "انتهت مهلة تحديد الموقع" };

export function LocateButton({ onPosition, variant = "dark", withNearest = true, testid = "locate-me-btn" }) {
  const [busy, setBusy] = useState(false);

  const locate = () => {
    if (!navigator.geolocation) return toast.error("المتصفح لا يدعم تحديد الموقع");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
        if (!withNearest) {
          onPosition(pos, null);
          setBusy(false);
          return;
        }
        try {
          const { data } = await api.get("/cabinets/nearest", { params: { lat: pos.lat, lng: pos.lng, limit: 3 } });
          onPosition(pos, data);
        } catch (e) {
          onPosition(pos, []);
          toast.error(errMsg(e));
        }
        setBusy(false);
      },
      (err) => { setBusy(false); toast.error(GEO_ERRORS[err.code] || "تعذر تحديد الموقع"); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };

  return (
    <button onClick={locate} disabled={busy} data-testid={testid} aria-label="موقعي الحالي" title="موقعي"
      className={`w-12 h-12 rounded-full text-white shadow-lg inline-flex items-center justify-center active:scale-95 transition-transform ${variant === "blue" ? "bg-blue-600" : "bg-slate-900"}`}>
      {busy ? <Loader2 className="w-6 h-6 animate-spin" /> : <LocateFixed className="w-6 h-6" />}
    </button>
  );
}

export function NearestCard({ items, onSelect, onClose }) {
  return (
    <div className="glass rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2 rise-in" data-testid="nearest-card">
      <div className="flex items-center">
        <h3 className="font-bold text-slate-900 text-sm">اقرب الكابينات لموقعك</h3>
        <button onClick={onClose} className="ms-auto w-9 h-9 rounded-full hover:bg-slate-100 inline-flex items-center justify-center" data-testid="nearest-close-btn" aria-label="اغلاق">
          <X className="w-4 h-4" />
        </button>
      </div>
      {items.length === 0 && <p className="text-sm text-slate-500" data-testid="nearest-empty">لا توجد كابينات قريبة</p>}
      <ul className="space-y-2 max-h-[38dvh] overflow-y-auto">
        {items.map((c, i) => (
          <li key={c.key} className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2" data-testid={`nearest-${c.key}`}>
            <button onClick={() => onSelect(c.cab_id)} className="w-full flex items-center gap-2 text-right" data-testid={`nearest-select-${c.key}`}>
              <span className={`w-7 h-7 rounded-lg text-white text-xs font-bold flex items-center justify-center ${i === 0 ? "bg-[#dc2626]" : "bg-slate-500"}`}>{i + 1}</span>
              <span className="mono-id text-slate-900">{c.cab_id}</span>
              <span className="text-xs text-slate-500 truncate">{c.name}</span>
              <span className="ms-auto text-sm font-bold text-sky-800 whitespace-nowrap" data-testid={`nearest-distance-${c.key}`}>{fmtDistance(c.distance_m)}</span>
            </button>
            <NavButtons lat={c.lat} lng={c.lng} compact testid={`nearest-${c.key}`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
