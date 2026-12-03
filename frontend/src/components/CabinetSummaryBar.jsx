import { X } from "lucide-react";
import { LayerGlyph } from "@/components/LayerGlyph";

export function CabinetSummaryBar({ data, onClear }) {
  const stat = (layer, n, label) => (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" data-testid={`summary-${layer}`}>
      <LayerGlyph layer={layer} size={11} /> <b className="tabular-nums">{n}</b> {label}
    </span>
  );
  return (
    <div className="glass rounded-2xl border border-slate-200 shadow-lg px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rise-in" data-testid="cabinet-summary-bar">
      <span className="mono-id text-base text-[#b91c1c]" data-testid="summary-cabinet-id">{data.cabinet.cab_id}</span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
        {stat("poles", data.poles.length, "عمود")}
        {stat("fats", data.fats.length, "FAT")}
        {stat("handholes", data.handholes.length, "حفرة")}
      </span>
      <button onClick={onClear} data-testid="clear-search-btn"
        className="ms-auto h-9 px-3 rounded-full bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition-transform">
        <X className="w-3.5 h-3.5" /> مسح البحث / عرض الكل
      </button>
    </div>
  );
}
