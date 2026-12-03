import L from "leaflet";

const cache = new Map();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function cached(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}

const hit = (inner, label, cls = "") =>
  `<div class="mk ${cls}">${label != null ? `<span class="mk-lbl">${esc(label)}</span>` : ""}${inner}</div>`;

const base = { className: "", iconSize: [28, 28], iconAnchor: [14, 14] };

export const poleIcon = (label) =>
  cached(`p|${label}`, () => L.divIcon({
    ...base,
    html: hit('<svg width="16" height="14" viewBox="0 0 16 14"><path d="M8 1 L15 13 H1 Z" fill="#16a34a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>', label),
  }));

export const fatIcon = (label) =>
  cached(`f|${label}`, () => L.divIcon({
    ...base,
    html: hit('<svg width="16" height="14" viewBox="0 0 16 14"><path d="M8 1 L15 13 H1 Z" fill="#16a34a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>', label, "mk-fat"),
  }));

export const holeIcon = (label) =>
  cached(`h|${label}`, () => L.divIcon({ ...base, html: hit('<span class="mk-hole"></span>', label, "mk-h") }));

export const cabinetIcon = (label) =>
  cached(`c|${label}`, () => L.divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div class="mk mk-cab"><span class="mk-cab-lbl">${esc(label)}</span><span class="mk-cab-box"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M9 8h6M9 12h6M9 16h6"/></svg></span></div>`,
  }));

export const vertexIcon = L.divIcon({ className: "", iconSize: [14, 14], iconAnchor: [7, 7], html: '<div class="mk-vtx"></div>' });
