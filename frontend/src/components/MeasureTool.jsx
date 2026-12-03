import { useEffect } from "react";
import { Marker, Polyline, Polygon, useMapEvents } from "react-leaflet";
import { X, Minus, Plus, Undo2, Pentagon, Crosshair } from "lucide-react";
import { vertexIcon } from "@/lib/markers";
import { dist, bearing, pathLength, polygonArea, fmtLen, fmtArea } from "@/lib/geo";
import { LocateButton } from "@/components/LocateButton";

export const HOVER = typeof window !== "undefined" && !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;

const LINE = { color: "#ffd21f", weight: 3.5, className: "measure-line" };

export function MeasureLayer({ measure }) {
  const { points, closed, target, addPoint, setTarget } = measure;
  const map = useMapEvents({
    click(e) {
      if (!closed) addPoint([e.latlng.lat, e.latlng.lng]);
    },
    mousemove(e) {
      if (HOVER) setTarget({ lat: e.latlng.lat, lng: e.latlng.lng, x: e.containerPoint.x, y: e.containerPoint.y });
    },
    move() {
      if (!HOVER) emitCenter();
    },
  });

  function emitCenter() {
    const c = map.getCenter();
    const p = map.latLngToContainerPoint(c);
    setTarget({ lat: c.lat, lng: c.lng, x: p.x, y: p.y });
  }

  useEffect(() => {
    if (!HOVER) emitCenter();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const last = points[points.length - 1];
  return (
    <>
      {points.length > 1 && (closed
        ? <Polygon positions={points} interactive={false} pathOptions={{ ...LINE, fillColor: "#ffd21f", fillOpacity: 0.16 }} />
        : <Polyline positions={points} interactive={false} pathOptions={LINE} />)}
      {!closed && last && target && (
        <Polyline positions={[last, [target.lat, target.lng]]} interactive={false} pathOptions={{ ...LINE, weight: 2, dashArray: "6 6" }} />
      )}
      {points.map((p, i) => <Marker key={i} position={p} icon={vertexIcon} interactive={false} />)}
    </>
  );
}

function computeInfo({ points, closed, target }) {
  const live = !closed && points.length > 0 && target;
  const last = points[points.length - 1];
  const t = target ? [target.lat, target.lng] : null;
  const length = pathLength(points, closed) + (live ? dist(last, t) : 0);
  const azimuth = live ? bearing(last, t) : points.length > 1 ? bearing(points[points.length - 2], last) : null;
  return { length, azimuth, area: closed ? polygonArea(points) : null };
}

function InfoBox({ measure, width }) {
  const { target, points } = measure;
  const info = computeInfo(measure);
  const x = target ? Math.min(target.x + 18, width - 210) : 12;
  const y = target ? target.y + 18 : 70;
  return (
    <div className="absolute z-[1001] pointer-events-none rounded-lg bg-slate-900/90 text-white text-xs font-semibold px-3 py-2 space-y-0.5 shadow-lg"
      style={{ left: Math.max(8, x), top: y }} dir="ltr" data-testid="measure-info">
      {points.length === 0 && <div className="text-amber-300" dir="rtl">اضغط على الخريطة لاضافة نقطة البداية</div>}
      <div data-testid="measure-length">Length: {fmtLen(info.length)}</div>
      {info.azimuth != null && <div data-testid="measure-azimuth">Azimuth: {info.azimuth.toFixed(2)}°</div>}
      {target && <div data-testid="measure-lat">Lat: {target.lat.toFixed(5)}</div>}
      {target && <div data-testid="measure-lon">Lon: {target.lng.toFixed(5)}</div>}
      {info.area != null && <div className="text-emerald-300" data-testid="measure-area">Area: {fmtArea(info.area)}</div>}
    </div>
  );
}

const round = "w-12 h-12 rounded-full shadow-lg inline-flex items-center justify-center active:scale-95 transition-transform";

export function MeasureOverlay({ measure, mapRef, onExit, onLocate }) {
  const { points, closed, target } = measure;
  const width = mapRef.current?.getSize().x || 400;
  return (
    <>
      <button onClick={onExit} data-testid="measure-close-btn" dir="ltr"
        className="absolute top-3 left-1/2 -translate-x-1/2 z-[1002] h-11 px-5 rounded-full bg-slate-900 text-white text-sm font-bold shadow-lg inline-flex items-center gap-2">
        Close measure tool <X className="w-4 h-4" />
      </button>
      <div className="absolute inset-0 z-[1000] pointer-events-none flex items-center justify-center" data-testid="measure-crosshair">
        <Plus className="w-9 h-9 text-slate-900 drop-shadow-[0_0_2px_#fff]" strokeWidth={1.5} />
      </div>
      <InfoBox measure={measure} width={width} />
      <div className="absolute bottom-10 inset-x-0 z-[1002] flex justify-center gap-2 pointer-events-none">
        {!HOVER && !closed && (
          <button onClick={() => target && measure.addPoint([target.lat, target.lng])} data-testid="measure-add-center-btn"
            className="pointer-events-auto h-11 px-4 rounded-full bg-blue-600 text-white text-sm font-bold shadow-lg inline-flex items-center gap-1.5">
            <Crosshair className="w-4 h-4" /> اضافة نقطة
          </button>
        )}
        {points.length > 0 && (
          <button onClick={measure.undo} data-testid="measure-undo-btn"
            className="pointer-events-auto h-11 px-4 rounded-full bg-white text-slate-800 text-sm font-bold shadow-lg inline-flex items-center gap-1.5">
            <Undo2 className="w-4 h-4" /> تراجع
          </button>
        )}
        {points.length >= 3 && !closed && (
          <button onClick={measure.closeShape} data-testid="measure-close-shape-btn"
            className="pointer-events-auto h-11 px-4 rounded-full bg-emerald-600 text-white text-sm font-bold shadow-lg inline-flex items-center gap-1.5">
            <Pentagon className="w-4 h-4" /> اغلاق الشكل
          </button>
        )}
      </div>
      <div className="absolute right-3 bottom-24 z-[1002] flex flex-col gap-2" data-testid="measure-controls">
        <LocateButton onPosition={onLocate} variant="blue" withNearest={false} testid="measure-locate-btn" />
        <button onClick={measure.clear} className={`${round} bg-red-600 text-white`} data-testid="measure-cancel-btn" aria-label="الغاء القياس"><X className="w-6 h-6" /></button>
        <button onClick={() => mapRef.current?.zoomOut()} className={`${round} bg-white text-slate-900`} data-testid="measure-zoom-out-btn" aria-label="تصغير"><Minus className="w-6 h-6" /></button>
        <button onClick={() => mapRef.current?.zoomIn()} className={`${round} bg-white text-slate-900`} data-testid="measure-zoom-in-btn" aria-label="تكبير"><Plus className="w-6 h-6" /></button>
      </div>
    </>
  );
}
