import { useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, CircleMarker, useMap, ZoomControl } from "react-leaflet";
import { makeIcon } from "@/lib/markers";
import { LAYERS, elementColor } from "@/lib/layers";
import { InfoPopup } from "@/components/InfoPopup";

const CENTER = [33.335, 44.43];
export const TILES = {
  street: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attr: "&copy; OpenStreetMap", maxNative: 19 },
  satellite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr: "Tiles &copy; Esri", maxNative: 19 },
};

function FitTo({ cabinet, elements }) {
  const map = useMap();
  useEffect(() => {
    if (!cabinet) return;
    const pts = [[cabinet.lat, cabinet.lng], ...elements.map((e) => [e.item.lat, e.item.lng])];
    if (pts.length > 1) map.flyToBounds(pts, { padding: [50, 50], maxZoom: 18, duration: 0.8 });
    else map.flyTo(pts[0], 17, { duration: 0.8 });
  }, [cabinet?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FocusOn({ focus, refs }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    map.flyTo([focus.lat, focus.lng], focus.zoom || 18, { duration: 0.6 });
    if (!focus.ref) return;
    const t = setTimeout(() => refs.current[focus.ref]?.openPopup(), 700);
    return () => clearTimeout(t);
  }, [focus, map, refs]);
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

export function MapView({ cabinet, elements, basemap, focus, myPos }) {
  const refs = useRef({});
  const tile = TILES[basemap];
  return (
    <div dir="ltr" className="absolute inset-0" data-testid="map-view">
      <MapContainer center={CENTER} zoom={12} maxZoom={20} zoomControl={false} className="w-full h-full">
        <TileLayer key={basemap} url={tile.url} attribution={tile.attr} maxNativeZoom={tile.maxNative} maxZoom={20} />
        <ZoomControl position="bottomleft" />
        <AutoResize />
        <FitTo cabinet={cabinet} elements={elements} />
        <FocusOn focus={focus} refs={refs} />
        {cabinet && elements.map(({ layer, item }) => (
          <Polyline key={`ln-${layer}-${item.key}`} positions={[[cabinet.lat, cabinet.lng], [item.lat, item.lng]]}
            pathOptions={{ color: elementColor(layer, item), weight: 2.5, opacity: 0.8, dashArray: "6 6" }} />
        ))}
        {cabinet && elements.map(({ layer, item }) => (
          <Marker key={`${layer}-${item.key}`} position={[item.lat, item.lng]} icon={makeIcon(LAYERS[layer].icon, elementColor(layer, item), 30)}
            ref={(el) => { refs.current[`${layer}:${item.key}`] = el; }}>
            <Popup autoPanPaddingTopLeft={[20, 170]}><InfoPopup layer={layer} item={item} /></Popup>
          </Marker>
        ))}
        {cabinet && (
          <Marker position={[cabinet.lat, cabinet.lng]} icon={makeIcon("cabinet", "#dc2626", 52)} zIndexOffset={1000}
            ref={(el) => { refs.current[`cabinets:${cabinet.key}`] = el; }}>
            <Popup autoPanPaddingTopLeft={[20, 170]}><InfoPopup layer="cabinets" item={cabinet} /></Popup>
          </Marker>
        )}
        {myPos && (
          <>
            <Circle center={[myPos.lat, myPos.lng]} radius={Math.min(myPos.acc || 0, 500)} pathOptions={{ color: "#0ea5e9", weight: 1, fillOpacity: 0.12 }} />
            <CircleMarker center={[myPos.lat, myPos.lng]} radius={9} pathOptions={{ color: "#fff", weight: 3, fillColor: "#0ea5e9", fillOpacity: 1 }}>
              <Popup><div data-testid="my-location-popup" className="font-semibold">موقعي الحالي</div></Popup>
            </CircleMarker>
          </>
        )}
      </MapContainer>
    </div>
  );
}
