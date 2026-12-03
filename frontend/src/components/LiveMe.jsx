import { useEffect, useRef } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";

const ANIM_MS = 900;
const ICON = L.divIcon({
  className: "",
  iconSize: [72, 72],
  iconAnchor: [36, 36],
  html: '<div class="me-wrap" data-testid="live-me-marker"><div class="me-arrow" style="opacity:0"><svg width="72" height="72" viewBox="0 0 72 72"><path d="M36 4 L48 26 L36 20 L24 26 Z" fill="#0ea5e9" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg></div><div class="me-dot"></div></div>',
});
const ease = (t) => 1 - (1 - t) ** 3;

export function LiveMe({ pos, follow, onUserDrag }) {
  const map = useMap();
  const ref = useRef(null);

  useEffect(() => {
    const ll = [pos.lat, pos.lng];
    const circle = L.circle(ll, { radius: Math.min(pos.acc || 0, 500), interactive: false, color: "#0ea5e9", weight: 1, fillOpacity: 0.12 }).addTo(map);
    const marker = L.marker(ll, { icon: ICON, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(map);
    ref.current = { marker, circle, raf: 0, rot: null };
    return () => {
      cancelAnimationFrame(ref.current.raf);
      marker.remove();
      circle.remove();
      ref.current = null;
    };
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = ref.current;
    if (!s) return;
    const from = s.marker.getLatLng();
    const to = L.latLng(pos.lat, pos.lng);
    cancelAnimationFrame(s.raf);
    if (!from.equals(to)) {
      const t0 = performance.now();
      const step = (now) => {
        const k = ease(Math.min(1, (now - t0) / ANIM_MS));
        const cur = L.latLng(from.lat + (to.lat - from.lat) * k, from.lng + (to.lng - from.lng) * k);
        s.marker.setLatLng(cur);
        s.circle.setLatLng(cur);
        if (k < 1) s.raf = requestAnimationFrame(step);
      };
      s.raf = requestAnimationFrame(step);
      if (follow) map.panTo(to, { animate: true, duration: ANIM_MS / 1000, easeLinearity: 0.5 });
    }
    s.circle.setRadius(Math.min(pos.acc || 0, 500));
    const el = s.marker.getElement()?.querySelector(".me-arrow");
    if (el && pos.heading != null) {
      const prev = s.rot ?? pos.heading;
      const delta = ((pos.heading - (prev % 360) + 540) % 360) - 180;
      s.rot = prev + delta;
      el.style.transform = `rotate(${s.rot}deg)`;
      el.style.opacity = "1";
    }
  }, [pos.lat, pos.lng, pos.acc, pos.heading, follow, map]);

  useEffect(() => {
    if (!follow || !onUserDrag) return undefined;
    map.on("dragstart", onUserDrag);
    return () => { map.off("dragstart", onUserDrag); };
  }, [map, follow, onUserDrag]);

  return null;
}
