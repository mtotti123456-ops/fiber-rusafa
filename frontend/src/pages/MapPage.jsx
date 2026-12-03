import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, WifiOff, Menu, Search, Ruler, X, Navigation } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { ELEMENT_LAYERS, isActive } from "@/lib/layers";
import { useAuth } from "@/context/AuthContext";
import { AdminBanner } from "@/components/AppHeader";
import { SearchBox } from "@/components/SearchBox";
import { MapView, TILES } from "@/components/MapView";
import { ElementsList } from "@/components/ElementsList";
import { LiveLocationButton, LiveNearestPill, LocationDeniedBanner, NearestCard } from "@/components/LocateButton";
import { dist } from "@/lib/geo";
import { MapMenu } from "@/components/MapMenu";
import { SelectedCard } from "@/components/SelectedCard";
import { MeasureOverlay } from "@/components/MeasureTool";
import { CabinetList } from "@/components/CabinetList";
import { CabinetSummaryBar } from "@/components/CabinetSummaryBar";

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return online;
}

function useMeasure() {
  const [active, setActive] = useState(false);
  const [points, setPoints] = useState([]);
  const [closed, setClosed] = useState(false);
  const [target, setTarget] = useState(null);
  const clear = () => { setPoints([]); setClosed(false); };
  return {
    active, points, closed, target, setTarget, clear,
    start: () => { clear(); setTarget(null); setActive(true); },
    stop: () => { clear(); setActive(false); },
    addPoint: (p) => setPoints((ps) => [...ps, p]),
    undo: () => { setClosed(false); setPoints((ps) => ps.slice(0, -1)); },
    closeShape: () => setClosed(true),
  };
}

const ARRIVE_M = 20;
const RESET_M = 40;

function useArrival(target, distance) {
  const [arrivedKey, setArrivedKey] = useState(null);
  const key = target?.key;
  useEffect(() => {
    if (!key || distance == null) return;
    if (distance <= ARRIVE_M && arrivedKey !== key) {
      setArrivedKey(key);
      toast.success(`وصلت للكابينة ${target.cab_id}`, { description: `على بعد ${Math.round(distance)} م`, duration: 6000 });
      if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    } else if (distance > RESET_M && arrivedKey === key) {
      setArrivedKey(null);
    }
  }, [key, distance, arrivedKey, target?.cab_id]);
  return !!key && arrivedKey === key;
}

const roundBtn = "w-12 h-12 rounded-full shadow-lg inline-flex items-center justify-center active:scale-95 transition-transform";

export default function MapPage() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const cab = params.get("cab") || "";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [basemap, setBasemap] = useState("street");
  const [visible, setVisible] = useState({ poles: true, fats: true, handholes: true });
  const [fatFilter, setFatFilter] = useState("all");
  const [focus, setFocus] = useState(null);
  const [myPos, setMyPos] = useState(null);
  const [nearest, setNearest] = useState(null);
  const [live, setLive] = useState(false);
  const [follow, setFollow] = useState(false);
  const [denied, setDenied] = useState(false);
  const [enableSignal, setEnableSignal] = useState(0);
  const stopFollow = useCallback(() => setFollow(false), []);
  const target = live ? nearest?.[0] : null;
  const liveDist = target && myPos ? dist([myPos.lat, myPos.lng], [target.lat, target.lng]) : null;
  const arrived = useArrival(target, liveDist);
  const [selected, setSelected] = useState(null);
  const [searchOpen, setSearchOpen] = useState(!cab);
  const [menuOpen, setMenuOpen] = useState(false);
  const measure = useMeasure();
  const mapRef = useRef(null);
  const scrollRef = useRef(null);
  const online = useOnline();

  useEffect(() => {
    setSelected(null);
    if (!cab) {
      setData(null);
      return;
    }
    setLoading(true);
    api.get(`/cabinets/${encodeURIComponent(cab)}/full`)
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e)); setData(null); })
      .finally(() => setLoading(false));
  }, [cab]);

  const elements = useMemo(() => {
    if (!data) return [];
    return ELEMENT_LAYERS.flatMap((l) => (visible[l] ? data[l] : [])
      .filter((it) => l !== "fats" || fatFilter === "all" || (fatFilter === "active") === isActive(it.status))
      .map((item) => ({ layer: l, item })));
  }, [data, visible, fatFilter]);

  const savePoints = data
    ? [[data.cabinet.lat, data.cabinet.lng], ...ELEMENT_LAYERS.flatMap((l) => data[l].map((it) => [it.lat, it.lng]))]
    : myPos ? [[myPos.lat, myPos.lng]] : null;

  const onFocus = (layer, item) => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setFocus({ lat: item.lat, lng: item.lng, n: Date.now() });
    setSelected({ layer, item });
  };

  const onPosition = (pos, items) => {
    setMyPos(pos);
    if (!items) {
      setFocus({ lat: pos.lat, lng: pos.lng, zoom: 18, n: Date.now() });
      return;
    }
    setSelected(null);
    setNearest(items);
    const pts = [[pos.lat, pos.lng], ...items.slice(0, 1).map((c) => [c.lat, c.lng])];
    const mid = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    setFocus({ lat: mid[0], lng: mid[1], zoom: 15, n: Date.now() });
  };

  const selectCab = (id) => {
    setNearest(null);
    setSearchOpen(false);
    setParams({ cab: id });
  };

  const startMeasure = () => {
    setSelected(null);
    setNearest(null);
    setSearchOpen(false);
    measure.start();
  };

  const controls = { basemap, setBasemap, visible, setVisible, fatFilter, setFatFilter };

  return (
    <div className="flex flex-col h-[100dvh]" data-testid="map-page">
      {isAdmin && <AdminBanner />}
      <div ref={scrollRef} className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {data ? (
          <aside className="order-2 lg:order-1 lg:w-[420px] lg:shrink-0 lg:overflow-y-auto bg-slate-50 lg:border-s border-slate-200">
            <ElementsList data={data} elements={elements} onFocus={onFocus} />
          </aside>
        ) : (
          <aside className="order-2 lg:order-1 lg:w-[400px] lg:shrink-0 lg:overflow-y-auto bg-slate-50 lg:border-s border-slate-200">
            <CabinetList onSelect={selectCab} />
          </aside>
        )}
        <div className={`relative isolate order-1 lg:order-2 lg:flex-1 lg:h-auto shrink-0 ${data ? "h-[68dvh]" : "h-[52dvh]"}`}>
          <MapView cabinet={data?.cabinet} elements={elements} cables={data?.cables} basemap={basemap} focus={focus} myPos={myPos}
            follow={live && follow} onUserDrag={stopFollow}
            selected={selected} onSelect={(s) => { setNearest(null); setSelected(s); }} measure={measure} mapRef={mapRef} />
          {loading && (
            <div className="absolute inset-0 z-[999] bg-white/40 flex items-center justify-center" data-testid="map-loading">
              <Loader2 className="w-8 h-8 animate-spin text-sky-700" />
            </div>
          )}
          {measure.active ? (
            <MeasureOverlay measure={measure} mapRef={mapRef} onExit={measure.stop} onLocate={onPosition} />
          ) : (
            <>
              <button onClick={() => setMenuOpen(true)} className={`${roundBtn} absolute top-3 right-3 z-[1001] bg-white text-slate-900`} data-testid="map-menu-btn" aria-label="القائمة">
                <Menu className="w-6 h-6" />
              </button>
              <div className="absolute top-3 left-3 z-[1001] flex gap-2" dir="ltr">
                <button onClick={() => setSearchOpen(!searchOpen)} className={`${roundBtn} bg-[#16a34a] text-white`} data-testid="search-toggle-btn" aria-label="بحث">
                  {searchOpen ? <X className="w-6 h-6" /> : <Search className="w-6 h-6" />}
                </button>
                <button onClick={startMeasure} className={`${roundBtn} bg-slate-900 text-white`} data-testid="measure-tool-btn" aria-label="قياس المسافة">
                  <Ruler className="w-6 h-6" />
                </button>
                <LiveLocationButton
                  autoStart
                  startSignal={enableSignal}
                  onDenied={() => setDenied(true)}
                  onGranted={() => setDenied(false)}
                  onFirstFix={(pos, auto) => {
                    setMyPos(pos);
                    setLive(true);
                    const f = !(auto && cab);
                    setFollow(f);
                    if (f) setFocus({ lat: pos.lat, lng: pos.lng, zoom: 17, n: Date.now() });
                    if (!auto) { setSelected(null); setSearchOpen(false); }
                  }}
                  onMove={setMyPos}
                  onNearest={setNearest}
                  onStop={() => { setMyPos(null); setNearest(null); setLive(false); setFollow(false); }} />
                {live && (
                  <button onClick={() => { if (!follow && myPos) setFocus({ lat: myPos.lat, lng: myPos.lng, zoom: mapRef.current?.getZoom() || 17, n: Date.now() }); setFollow(!follow); }}
                    data-testid="follow-toggle-btn" aria-pressed={follow} aria-label="المتابعة التلقائية"
                    className={`h-12 min-w-12 px-3 rounded-full shadow-lg inline-flex items-center gap-1.5 font-bold text-sm active:scale-95 transition-transform border ${follow ? "bg-[#0ea5e9] text-white border-white" : "bg-slate-900 text-white"}`}>
                    <Navigation className="w-5 h-5" />
                    <span className="hidden sm:inline">{follow ? "متابعة" : "تابعني"}</span>
                  </button>
                )}
              </div>
              <div className="absolute top-[72px] inset-x-3 z-[1001] space-y-2 max-w-xl mx-auto">
                {denied && !live && (
                  <LocationDeniedBanner onEnable={() => setEnableSignal((n) => n + 1)} onClose={() => setDenied(false)} />
                )}
                {!online && (
                  <div className="rounded-xl bg-amber-100 text-amber-900 text-sm font-semibold px-3 py-2 flex items-center gap-2 shadow" data-testid="offline-banner">
                    <WifiOff className="w-4 h-4" /> بدون انترنت - تظهر الخرائط والكابينات المحفوظة فقط
                  </div>
                )}
                {searchOpen && <SearchBox initial={cab} onSelect={selectCab} />}
                {data && !searchOpen && (
                  <CabinetSummaryBar data={data} onClear={() => { setParams({}); setSelected(null); setSearchOpen(true); }} />
                )}
              </div>
              <div className="absolute bottom-3 inset-x-3 z-[1001] flex flex-col gap-2 pointer-events-none">
                {target && !selected && (
                  <div className="pointer-events-auto max-w-md w-full"><LiveNearestPill cab={target} distance={liveDist} arrived={arrived} onSelect={selectCab} onClose={() => setNearest(null)} /></div>
                )}
                {nearest && !live && !selected && (
                  <div className="pointer-events-auto max-w-md"><NearestCard items={nearest} onSelect={selectCab} onClose={() => setNearest(null)} /></div>
                )}
                {selected && (
                  <div className="pointer-events-auto max-w-md w-full mb-6"><SelectedCard selected={selected} onClose={() => setSelected(null)} /></div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <MapMenu open={menuOpen} onOpenChange={setMenuOpen} isAdmin={isAdmin} controls={controls}
        savePoints={savePoints} template={TILES[basemap].url} cabinet={data?.cabinet} />
    </div>
  );
}
