import { useMemo } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, Polyline, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

function numOf(p) {
  if (p.pole_no !== null && p.pole_no !== undefined && p.pole_no !== "") {
    return parseInt(p.pole_no, 10);
  }
  if (p.fat_no !== null && p.fat_no !== undefined && p.fat_no !== "") {
    const m = String(p.fat_no).match(/\d+/g);
    if (m) return parseInt(m[0], 10);
  }
  if (p.pole_id !== null && p.pole_id !== undefined && p.pole_id !== "") {
    const m = String(p.pole_id).match(/\d+/g);
    if (m) return parseInt(m[0], 10);
  }
  return 9999;
}

function NetworkLines({ elements }) {
  const fats = elements
    .filter((e) => e.layer !== "handholes" && e.layer !== "poles" && e.layer !== "holes")
    .map((e) => e.item)
    .filter((p) => p && p.lat && p.lng);

  const chain = [...fats]
    .sort((a, b) => numOf(a) - numOf(b))
    .map((p) => [parseFloat(p.lat), parseFloat(p.lng)]);

  if (chain.length < 2) return null;

  return (
    <Polyline
      positions={chain}
      interactive={false}
      pathOptions={{ color: "#16a34a", weight: 4, opacity: 1 }}
    />
  );
}

const ICON = {
  cabinets: (n) =>
    L.divIcon({
      className: "",
      html: `<div style="background:#dc2626;color:#fff;font-weight:700;font-size:11px;padding:2px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.4)">${n}</div>`,
    }),
  fats: (n) =>
    L.divIcon({
      className: "",
      html: `<div style="background:#2563eb;color:#fff;font-weight:700;font-size:11px;padding:2px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.4)">FAT${n}</div>`,
    }),
  handholes: (n) =>
    L.divIcon({
      className: "",
      html: `<div style="background:#f59e0b;color:#fff;font-weight:700;font-size:11px;padding:2px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.4)">${n}</div>`,
    }),
};

function Fit({ bounds }) {
  const map = useMap();
  useMemo(() => {
    if (bounds) map.fitBounds(bounds, { padding: [40, 40] });
  }, [bounds, map]);
  return null;
}

export function MapView({ cabinet, elements, selected, onSelect }) {
  const bounds = useMemo(() => {
    const pts = [];
    if (cabinet) pts.push([parseFloat(cabinet.lat), parseFloat(cabinet.lng)]);
    elements.forEach((e) => {
      if (e.item && e.item.lat && e.item.lng) {
        pts.push([parseFloat(e.item.lat), parseFloat(e.item.lng)]);
      }
    });
    return pts.length ? pts : null;
  }, [cabinet, elements]);

  const center = cabinet
    ? [parseFloat(cabinet.lat), parseFloat(cabinet.lng)]
    : [33.3152, 44.3661];

  return (
    <MapContainer center={center} zoom={15} style={{ height: "100%", width: "100%" }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Fit bounds={bounds} />

      {cabinet && <NetworkLines elements={elements} />}

      {cabinet && (
        <Marker
          position={[parseFloat(cabinet.lat), parseFloat(cabinet.lng)]}
          icon={ICON.cabinets(cabinet.code)}
          eventHandlers={{ click: () => onSelect && onSelect({ layer: "cabinets", item: cabinet }) }}
        />
      )}

      {elements
        .filter((e) => e.layer !== "poles")
        .map((e, i) => {
          const item = e.item;
          if (!item || !item.lat || !item.lng) return null;
          const label =
            e.layer === "fats"
              ? numOf(item)
              : item.code || item.fat_no || item.name || i + 1;
          const iconFn = ICON[e.layer] || ICON.fats;
          return (
            <Marker
              key={`${e.layer}-${i}`}
              position={[parseFloat(item.lat), parseFloat(item.lng)]}
              icon={iconFn(label)}
              eventHandlers={{ click: () => onSelect && onSelect(e) }}
            />
          );
        })}
    </MapContainer>
  );
}

export default MapView;
