import L from "leaflet";

const SVG = {
  cabinet: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M9 7.5h6M9 11h6M9 14.5h6"/><circle cx="12" cy="18" r=".8" fill="#fff"/>',
  pole: '<path d="M12 3v18M7 7h10M8.5 11h7"/><path d="M9 21h6"/>',
  fat: '<rect x="5" y="5" width="14" height="14" rx="2.5"/><circle cx="9.5" cy="10" r="1" fill="#fff"/><circle cx="14.5" cy="10" r="1" fill="#fff"/><circle cx="9.5" cy="14.5" r="1" fill="#fff"/><circle cx="14.5" cy="14.5" r="1" fill="#fff"/>',
  hole: '<circle cx="12" cy="12" r="7.5"/><path d="M7 10h10M7 14h10"/>',
};

const cache = new Map();

export function makeIcon(kind, color, size) {
  const k = `${kind}-${color}-${size}`;
  if (cache.has(k)) return cache.get(k);
  const cls = kind === "cabinet" ? "fmk fmk-cab" : "fmk";
  const s = Math.round(size * 0.62);
  const icon = L.divIcon({
    className: "",
    html: `<div class="${cls}" style="background:${color};width:${size}px;height:${size}px"><svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SVG[kind]}</svg></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
  cache.set(k, icon);
  return icon;
}
