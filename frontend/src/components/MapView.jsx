import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, Polyline, Circle, CircleMarker, ScaleControl, useMap } from "react-leaflet";
import { bearing } from "@/lib/geo";
import { cabinetIcon, fatIcon, holeIcon } from "@/lib/markers";
import { isActive } from "@/lib/layers";
import { MeasureLayer } from "@/components/MeasureTool";

const CENTER = [33.335, 44.43];
export const TILES = {
  street: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attr: "&copy; OpenStreetMap", maxNative: 19 },
  satellite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr: "Tiles &copy; Esri", maxNative: 19 },
};

const numOf = (p) => {
  const m = String(p.pole_no || p.pole_id).match(/\d+/g);
  return m ? parseInt(m[m.length - 1], 10) : Number.MAX_SAFE_INTEGER;
};

const ICON = {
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

function NetworkLines({ elements, cables }) {
  const poles = elements.filter((e) => e.layer === "poles").map((e) => e.item);
  const chain = [...poles].sort((a, b) => numOf(a) - numOf(b)).map((p) => [p.lat, p.lng]);
  return (
    <>
      {cables.length > 0
        ? cables.flatMap((cb) => cb.lines.map((ln, i) => (
          <Polyline key={`cl-${cb.key}-${i}`} positions={ln} interactive={false} pathOptions={{ color: "#16a34a", weight: 4.5, opacity: 0.95 }} />
        )))
        : chain.length > 1 && <Polyline positions={chain} interactive={false} pathOptions={{ color: "#16a34a", weight: 4.5, opacity: 0.95 }} />}
    </>
  );
}

function FollowMe({ pos }) {
  const map = useMap();
  const start = useRef(`${pos.lat},${pos.lng}`);
  useEffect(() => {
    if (start.current === `${pos.lat},${pos.lng}`) {
      return;
    }
    start.current = null;
    map.panTo([pos.lat, pos.lng], { animate: true, duration: 0.6 });
  }, [map, pos.lat, pos.lng]);
  return null;
}

function TargetArrow({ pos, target }) {
  const deg = Math.round(bearing([pos.lat, pos.lng], [target.lat, target.lng]));
  const icon = useMemo(() => L.divIcon({
    className: "", iconSize: [64, 64], iconAnchor: [32, 32],
    html: `<div class="walk-arrow" style="transform:rotate(${deg}deg)"><svg width="64" height="64" viewBox="0 0 64 64"><path d="M32 2 L42 20 L32 15 L22 20 Z" fill="#0ea5e9" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg></div>`,
  }), [deg]);
  return <Marker position={[pos.lat, pos.lng]} icon={icon} interactive={false} keyboard={false} zIndexOffset={900} />;
}

function MyPosition({ pos }) {
  return (
    <>
      <Circle center={[pos.lat, pos.lng]} radius={Math.min(pos.acc || 0, 500)} interactive={false} pathOptions={{ color: "#0ea5e9", weight: 1, fillOpacity: 0.12 }} />
      <CircleMarker center={[pos.lat, pos.lng]} radius={9} interactive={false} pathOptions={{ color: "#fff", weight: 3, fillColor: "#0ea5e9", fillOpacity: 1 }} />
    </>
  );
}

export function MapView({ cabinet, elements, cables = [], basemap, focus, myPos, target, follow, selected, onSelect, measure, mapRef }) {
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
        {cabinet && <NetworkLines elements={elements} cables={visibleCables(cables, elements)} />}
        {cabinet && elements.filter((e) => e.layer !== "poles").map(({ layer, item }) => (
          <Marker key={`${layer}-${item.key}-${m}`} position={[item.lat, item.lng]} icon={ICON[layer](item)} interactive={!m}
            eventHandlers={{ click: () => onSelect({ layer, item }) }} />
        ))}
        {cabinet && (
          <Marker key={`cab-${m}`} position={[cabinet.lat, cabinet.lng]} icon={cabinetIcon(cabinet.cab_id)} zIndexOffset={1000} interactive={!m}
            eventHandlers={{ click: () => onSelect({ layer: "cabinets", item: cabinet }) }} />
        )}
        {selected && !m && (
          <CircleMarker center={[selected.item.lat, selected.item.lng]} radius={17} interactive={false} pathOptions={{ color: "#16a34a", weight: 3, fill: false }} />
        )}
        {myPos && <MyPosition pos={myPos} />}
        {myPos && target && <TargetArrow pos={myPos} target={target} />}
        {myPos && follow && <FollowMe pos={myPos} />}
        {m && <MeasureLayer measure={measure} />}
      </MapContainer>
    </div>
  );
}
