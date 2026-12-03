import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, MapPinned } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { ELEMENT_LAYERS, isActive } from "@/lib/layers";
import { AppHeader } from "@/components/AppHeader";
import { SearchBox } from "@/components/SearchBox";
import { MapControls } from "@/components/MapControls";
import { MapView } from "@/components/MapView";
import { ElementsList } from "@/components/ElementsList";

export default function MapPage() {
  const [params, setParams] = useSearchParams();
  const cab = params.get("cab") || "";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [basemap, setBasemap] = useState("street");
  const [visible, setVisible] = useState({ poles: true, fats: true, handholes: true });
  const [fatFilter, setFatFilter] = useState("all");
  const [focus, setFocus] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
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

  const onFocus = (layer, item) => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setFocus({ ref: `${layer}:${item.key}`, lat: item.lat, lng: item.lng, n: Date.now() });
  };

  return (
    <div className="flex flex-col h-[100dvh]" data-testid="map-page">
      <AppHeader />
      <div ref={scrollRef} className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {data && (
          <aside className="order-2 lg:order-1 lg:w-[420px] lg:shrink-0 lg:overflow-y-auto bg-slate-50 lg:border-s border-slate-200">
            <ElementsList data={data} elements={elements} onFocus={onFocus} />
          </aside>
        )}
        <div className={`relative order-1 lg:order-2 lg:flex-1 lg:h-auto ${data ? "h-[62dvh] shrink-0" : "flex-1 min-h-[400px]"}`}>
          <MapView cabinet={data?.cabinet} elements={elements} basemap={basemap} focus={focus} />
          <div className="absolute top-3 inset-x-3 z-[1000] space-y-2 max-w-2xl">
            <SearchBox initial={cab} onSelect={(id) => setParams({ cab: id })} />
            <MapControls basemap={basemap} setBasemap={setBasemap} visible={visible} setVisible={setVisible}
              fatFilter={fatFilter} setFatFilter={setFatFilter} />
          </div>
          {loading && (
            <div className="absolute inset-0 z-[999] bg-white/40 flex items-center justify-center" data-testid="map-loading">
              <Loader2 className="w-8 h-8 animate-spin text-sky-700" />
            </div>
          )}
          {!data && !loading && (
            <div className="absolute bottom-8 inset-x-4 z-[1000] mx-auto max-w-md glass rounded-2xl border border-slate-200 shadow-lg p-4 flex items-center gap-3 rise-in" data-testid="map-empty-hint">
              <MapPinned className="w-8 h-8 text-[#dc2626] shrink-0" />
              <p className="text-sm text-slate-700">ابحث عن رقم الكابينة لعرضها مع اعمدتها وصناديق FAT والحفر اليدوية التابعة لها.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
