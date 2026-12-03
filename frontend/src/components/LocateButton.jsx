import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LocateFixed, Loader2, X } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { fmtDistance } from "@/lib/offline";
import { NavButtons, WazeIcon, MapsIcon, wazeUrl, gmapsUrl } from "@/components/NavButtons";
import { whenSplashDone } from "@/components/SplashScreen";

const GEO_ERRORS = { 1: "تم رفض صلاحية الموقع، فعّلها من اعدادات المتصفح", 2: "تعذر تحديد الموقع", 3: "انتهت مهلة تحديد الموقع" };

const movedM = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371000;
};

const bearingDeg = (a, b) => {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return ((Math.atan2(y, x) / r) + 360) % 360;
};

export function LiveLocationButton({ onFirstFix, onMove, onNearest, onStop, autoStart = false, startRef, onDenied, onGranted }) {
  const [state, setState] = useState("off");
  const watchRef = useRef(null);
  const lastRef = useRef(null);
  const headRef = useRef({ from: null, deg: null });

  const withHeading = (p) => {
    const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
    const h = headRef.current;
    const gps = p.coords.heading;
    if (gps != null && !Number.isNaN(gps) && (p.coords.speed || 0) > 0.5) {
      h.deg = gps;
      h.from = pos;
    } else if (!h.from) {
      h.from = pos;
    } else if (movedM(h.from, pos) > Math.max(3, Math.min(pos.acc || 0, 15) / 2)) {
      h.deg = bearingDeg(h.from, pos);
      h.from = pos;
    }
    return { ...pos, heading: h.deg };
  };

  const fetchNearest = async (pos) => {
    lastRef.current = pos;
    try {
      const { data } = await api.get("/cabinets/nearest", { params: { lat: pos.lat, lng: pos.lng, limit: 1 } });
      onNearest(data);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const stop = () => {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    lastRef.current = null;
    headRef.current = { from: null, deg: null };
    setState("off");
    onStop();
  };

  const start = (auto = false) => {
    if (!navigator.geolocation) return auto ? undefined : toast.error("المتصفح لا يدعم تحديد الموقع");
    if (watchRef.current != null) return undefined;
    setState("wait");
    let first = true;
    watchRef.current = navigator.geolocation.watchPosition(
      (p) => {
        const pos = withHeading(p);
        if (first) {
          first = false;
          setState("on");
          onGranted?.();
          onFirstFix(pos, auto);
          fetchNearest(pos);
          return;
        }
        onMove(pos);
        if (!lastRef.current || movedM(lastRef.current, pos) > 50) fetchNearest(pos);
      },
      (err) => {
        if (err.code === 1 || first) {
          if (!(auto && err.code === 1)) toast.error(GEO_ERRORS[err.code] || "تعذر تحديد الموقع");
          if (err.code === 1) onDenied?.();
          stop();
        }
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 },
    );
    return undefined;
  };

  useEffect(() => {
    if (!autoStart) return undefined;
    return whenSplashDone((res) => {
      if (res.status === "granted" || res.status === "unavailable") {
        start(true);
        return;
      }
      if (res.status !== "nosplash") {
        onDenied?.();
        return;
      }
      const perms = navigator.permissions?.query?.({ name: "geolocation" });
      if (!perms) {
        onDenied?.();
        return;
      }
      perms.then((s) => (s.state === "granted" ? start(true) : onDenied?.())).catch(() => onDenied?.());
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (startRef) startRef.current = () => start(false);

  useEffect(() => () => {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
  }, []);

  const on = state === "on";
  return (
    <button onClick={state === "off" ? () => start(false) : stop} data-testid="live-location-btn" aria-pressed={on}
      className={`h-12 px-4 rounded-full shadow-lg inline-flex items-center gap-2 font-bold text-sm active:scale-95 transition-transform border ${on ? "bg-[#0ea5e9] text-white border-white" : "bg-slate-900 text-white"}`}>
      {state === "wait" ? <Loader2 className="w-5 h-5 animate-spin" /> : on && <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />}
      <span>موقعي 📍</span>
    </button>
  );
}

export function LocationDeniedBanner({ onEnable, onClose }) {
  return (
    <div className="glass rounded-2xl border border-slate-200 shadow-xl p-3 flex items-center gap-3 rise-in" data-testid="location-denied-banner">
      <LocateFixed className="w-6 h-6 shrink-0 text-sky-700" />
      <p className="flex-1 text-sm font-semibold text-slate-900">فعل الموقع حتى تشوف أقرب كابينة</p>
      <button onClick={onEnable} className="h-10 px-4 rounded-full bg-[#0369a1] text-white text-sm font-bold whitespace-nowrap active:scale-95 transition-transform" data-testid="location-enable-btn">فعل الموقع</button>
      <button onClick={onClose} className="w-9 h-9 shrink-0 rounded-full hover:bg-slate-100 inline-flex items-center justify-center" data-testid="location-denied-close-btn" aria-label="اغلاق">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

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

export function LiveNearestPill({ cab, distance, arrived, onSelect, onClose }) {
  const icon = "w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center active:scale-95 transition-transform";
  return (
    <div className={`glass rounded-full border shadow-xl ps-1.5 pe-1.5 py-1.5 flex items-center gap-2 rise-in ${arrived ? "border-[#39ff14] neon-glow" : "border-slate-200"}`} data-testid="live-nearest-pill">
      <button onClick={onClose} className="w-9 h-9 shrink-0 rounded-full hover:bg-slate-100 inline-flex items-center justify-center" data-testid="live-nearest-close-btn" aria-label="اغلاق">
        <X className="w-4 h-4" />
      </button>
      <button onClick={() => onSelect(cab.cab_id)} className="min-w-0 flex-1 flex items-center gap-2 text-right" data-testid="live-nearest-select">
        <span className="mono-id text-slate-900 truncate">{cab.cab_id}</span>
        <span className="ms-auto text-sm font-bold text-sky-800 whitespace-nowrap tabular-nums" data-testid="live-nearest-distance">
          {arrived ? "وصلت" : fmtDistance(Math.round(distance))}
        </span>
      </button>
      <a href={wazeUrl(cab.lat, cab.lng)} target="_blank" rel="noopener noreferrer" className={`${icon} bg-[#33ccff]`} style={{ color: "#06263a" }} data-testid="live-nearest-waze-btn" aria-label="Waze"><WazeIcon /></a>
      <a href={gmapsUrl(cab.lat, cab.lng)} target="_blank" rel="noopener noreferrer" className={`${icon} bg-[#16a34a]`} style={{ color: "#fff" }} data-testid="live-nearest-gmaps-btn" aria-label="Google Maps"><MapsIcon /></a>
    </div>
  );
}

export function NearestCard({ items, onSelect, onClose }) {
  return (
    <div className="glass rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2 rise-in" data-testid="nearest-card">
      <div className="flex items-center">
        <h3 className="font-bold text-slate-900 text-sm">{items.length === 1 ? "اقرب كابينة لموقعك" : "اقرب الكابينات لموقعك"}</h3>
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
