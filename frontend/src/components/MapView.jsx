import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Circle, CircleMarker, ScaleControl, useMap } from "react-leaflet";
import { cabinetIcon, poleIcon, fatIcon, holeIcon } from "@/lib/markers";
import { isActive } from "@/lib/layers";
import { MeasureLayer } from "@/components/MeasureTool";

const CENTER = [33.335, 44.43];
export const TILES = {
  street: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attr: "&copy; OpenStreetMap", maxNative: 19 },
  satellite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr: "Tiles &copy; Esri", maxNative: 19 },
};

const nk = (v) => String(v || "").replace(/\s+/g, "").toUpperCase();
const numOf = (p) => {
  const m = String(p.pole_no || p.pole_id).match(/\d+/g);
  return m ? parseInt(m[m.length - 1], 10) : Number.MAX_SAFE_INTEGER;
};

const ICON = {
  poles: (it) => poleIcon(it.pole_no || it.pole_id),
  fats: (it) => fatIcon(it.fat_no || it.fat_id, isActive(it.status)),
  handholes: (it) => holeIcon(it.hole_no || it.hole_id),
};

const visibleCables = (cables, elements) => (elements.some((e) => e.layer === "poles") ? cables : []);

function FitTo({ cabinet, elements }) {
  const map = useMap();
  useEffect(() => {
    if (!cabinet) return;
    const pts = [[cabinet.lat, cabinet.lng], ...elements.map((e) => [e.item.lat, e.item.lng])];
    if (pts.length > 1) map.flyToBounds(pts, { paddingTopLeft: [70, 90], paddingBottomRight: [70, 60], maxZoom: 18, duration: 0.8 });
    else map.flyTo(pts[0], 17, { duration: 0.8 });
  }, [cabinet?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FocusOn({ focus }) {
  const map = useMap();
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], focus.zoom || 18, { duration: 0.6 });
  }, [focus, map]);
  return null;
}

function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function NetworkLines({ cabinet, elements, cables }) {
  const c = [cabinet.lat, cabinet.lng];
  const of = (l) => elements.filter((e) => e.layer === l).map((e) => e.item);
  const poles = of("poles");
  const chain = [...poles].sort((a, b) => numOf(a) - numOf(b)).map((p) => [p.lat, p.lng]);
  const byNo = new Map(poles.map((p) => [nk(p.pole_no), p]));
  return (
    <>
      {cables.length > 0
        ? cables.flatMap((cb) => cb.lines.map((ln, i) => (
          <Polyline key={`cl-${cb.key}-${i}`} positions={ln} interactive={false} pathOptions={{ color: "#16a34a", weight: 4.5, opacity: 0.95 }} />
        )))
        : chain.length > 1 && <Polyline positions={chain} interactive={false} pathOptions={{ color: "#16a34a", weight: 4.5, opacity: 0.95 }} />}
      {poles.map((p) => (
        <Polyline key={`cb-${p.key}`} positions={[c, [p.lat, p.lng]]} interactive={false} pathOptions={{ color: "#2563eb", weight: 2.5, opacity: 0.85, dashArray: "8 5" }} />
      ))}
      {of("fats").map((f) => {
        const p = byNo.get(nk(f.pole_no));
        return (
          <Polyline key={`fl-${f.key}`} positions={[p ? [p.lat, p.lng] : c, [f.lat, f.lng]]} interactive={false}
            pathOptions={{ color: isActive(f.status) ? "#16a34a" : "#64748b", weight: 2, dashArray: "4 4" }} />
        );
      })}
      {of("handholes").map((h) => (
        <Polyline key={`hl-${h.key}`} positions={[c, [h.lat, h.lng]]} interactive={false} pathOptions={{ color: "#dc2626", weight: 1.5, opacity: 0.6, dashArray: "3 6" }} />
      ))}
    </>
  );
}

function MyPosition({ pos }) {
  return (
    <>
      <Circle center={[pos.lat, pos.lng]} radius={Math.min(pos.acc || 0, 500)} interactive={false} pathOptions={{ color: "#0ea5e9", weight: 1, fillOpacity: 0.12 }} />
      <CircleMarker center={[pos.lat, pos.lng]} radius={9} interactive={false} pathOptions={{ color: "#fff", weight: 3, fillColor: "#0ea5e9", fillOpacity: 1 }} />
    </>
  );
}

export function MapView({ cabinet, elements, cables = [], basemap, focus, myPos, selected, onSelect, measure, mapRef }) {
  const tile = TILES[basemap];
  const m = measure.active;
  return (
    <div dir="ltr" className="absolute inset-0" data-testid="map-view">
      <MapContainer ref={mapRef} center={CENTER} zoom={12} maxZoom={20} zoomControl={false} className="w-full h-full">
        <TileLayer key={basemap} url={tile.url} attribution={tile.attr} maxNativeZoom={tile.maxNative} maxZoom={20} />
        <ScaleControl position="bottomright" imperial={false} />
        <AutoResize />
        <FitTo cabinet={cabinet} elements={elements} />
        <FocusOn focus={focus} />
        {cabinet && <NetworkLines cabinet={cabinet} elements={elements} cables={visibleCables(cables, elements)} />}
        {cabinet && elements.map(({ layer, item }) => (
          <Marker key={`${layer}-${item.key}-${m}`} position={[item.lat, item.lng]} icon={ICON[layer](item)} interactive={!m}
            eventHandlers={{ click: () => onSelect({ layer, item }) }} />
        ))}
        {cabinet && (
          <Marker key={`cab-${m}`} position={[cabinet.lat, cabinet.lng]} icon={cabinetIcon(cabinet.cab_id)} zIndexOffset={1000} interactive={!m}
            eventHandlers={{ click: () => onSelect({ layer: "cabinets", item: cabinet }) }} />
        )}
        {selected && !m && (
          <CircleMarker center={[selected.item.lat, selected.item.lng]} radius={17} interactive={false} pathOptions={{ color: "#0ea5e9", weight: 3, fill: false }} />
        )}
        {myPos && <MyPosition pos={myPos} />}
        {m && <MeasureLayer measure={measure} />}
      </MapContainer>
    </div>
  );
}
