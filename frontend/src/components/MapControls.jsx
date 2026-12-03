import { Layers, Satellite, Map as MapIcon } from "lucide-react";
import { LAYERS, ELEMENT_LAYERS } from "@/lib/layers";

const chip = "h-10 px-3 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 border transition-colors active:scale-95";

const FAT_FILTERS = [
  { v: "all", label: "الكل" },
  { v: "active", label: "Active" },
  { v: "inactive", label: "In-Active" },
];

export function MapControls({ basemap, setBasemap, visible, setVisible, fatFilter, setFatFilter }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" data-testid="map-controls">
      <button onClick={() => setBasemap(basemap === "street" ? "satellite" : "street")} data-testid="basemap-toggle-btn"
        className={`${chip} glass border-slate-200 text-slate-800 shadow`}>
        {basemap === "street" ? <Satellite className="w-4 h-4" /> : <MapIcon className="w-4 h-4" />}
        {basemap === "street" ? "قمر صناعي" : "خريطة الشارع"}
      </button>
      {ELEMENT_LAYERS.map((l) => (
        <button key={l} onClick={() => setVisible({ ...visible, [l]: !visible[l] })} data-testid={`layer-toggle-${l}`}
          aria-pressed={visible[l]}
          className={`${chip} shadow ${visible[l] ? "text-white border-transparent" : "glass text-slate-500 border-slate-200 line-through"}`}
          style={visible[l] ? { background: LAYERS[l].color } : undefined}>
          <Layers className="w-4 h-4" />{LAYERS[l].label}
        </button>
      ))}
      <div className="glass border border-slate-200 rounded-full shadow flex items-center p-1 shrink-0" data-testid="fat-filter">
        <span className="text-xs font-semibold text-slate-500 px-2">FAT</span>
        {FAT_FILTERS.map((f) => (
          <button key={f.v} onClick={() => setFatFilter(f.v)} data-testid={`fat-filter-${f.v}`}
            className={`h-8 px-3 rounded-full text-xs font-semibold transition-colors ${
              fatFilter === f.v ? (f.v === "inactive" ? "bg-[#64748b] text-white" : "bg-[#16a34a] text-white") : "text-slate-600"
            }`}>
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
