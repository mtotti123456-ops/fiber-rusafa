import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import { poleIcon, fatIcon, holeIcon, cabinetIcon } from "@/lib/markers";
import { isActive } from "@/lib/layers";

function FitAll({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [30, 30], maxZoom: 18 });
  }, [map, points]);
  return null;
}

export function CabinetMiniMap({ data }) {
  const { cabinet, poles, fats, handholes, cables } = data;
  const points = [[cabinet.lat, cabinet.lng], ...[...poles, ...fats, ...handholes].map((e) => [e.lat, e.lng])];
  return (
    <div dir="ltr" className="h-[380px] rounded-2xl overflow-hidden border border-slate-200" data-testid="cabinet-mini-map">
      <MapContainer center={[cabinet.lat, cabinet.lng]} zoom={16} maxZoom={20} className="w-full h-full">
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" maxNativeZoom={19} maxZoom={20} />
        <FitAll points={points} />
        {cables.flatMap((cb) => (cb.lines || []).map((ln, i) => (
          <Polyline key={`${cb.key}-${i}`} positions={ln} interactive={false} pathOptions={{ color: "#16a34a", weight: 4, opacity: 0.95 }} />
        )))}
        {handholes.map((h) => <Marker key={h.key} position={[h.lat, h.lng]} icon={holeIcon(h.hole_no)} />)}
        {fats.map((f) => <Marker key={f.key} position={[f.lat, f.lng]} icon={fatIcon(f.fat_no, isActive(f.status) || !f.status)} />)}
        {poles.map((p) => <Marker key={p.key} position={[p.lat, p.lng]} icon={poleIcon(p.pole_no)} />)}
        <Marker position={[cabinet.lat, cabinet.lng]} icon={cabinetIcon(cabinet.cab_id)} />
      </MapContainer>
    </div>
  );
}
